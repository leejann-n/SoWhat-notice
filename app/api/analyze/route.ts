// POST /api/analyze — 공지 분석 (PRD API 명세, FR-05·06·07·12·13)
import { nanoid } from "nanoid";
import {
  AiTimeoutError,
  AiTruncatedError,
  extractWithFallback,
  TIMEOUT_MS,
  transcribe,
  type ExtractVia,
  type ImageInput,
} from "@/lib/ai/client";
import {
  ANALYZE_ERRORS,
  IMAGE_MAX_BYTES,
  IMAGE_MAX_COUNT,
  IMAGE_TYPES,
  PDF_IMAGES_MAX_BYTES,
  PDF_IMAGE_MAX_COUNT,
  PDF_SOURCE,
  TEXT_MAX,
  TEXT_MIN,
  type AnalyzeErrorBody,
  type AnalyzeErrorCode,
  type AnalyzeEvent,
  type ImageType,
} from "@/lib/ai/protocol";
import { normalizeText } from "@/lib/core/normalize";
import { postProcess } from "@/lib/core/pipeline";
import { truncate } from "@/lib/core/review";
import { FILE_MESSAGES } from "@/lib/files/rules";
import { createRateLimiter } from "@/lib/server/rateLimit";

export const maxDuration = 60;

const MIN_TRANSCRIPT = 50;
const MAX_TITLE = 40;
const MAX_BODY = IMAGE_MAX_COUNT * IMAGE_MAX_BYTES + 1024 * 1024;

const checkRate = createRateLimiter();

type Input = { noticeDate: string } & ({ text: string } | { images: File[] });

class RequestError extends Error {
  constructor(
    readonly code: AnalyzeErrorCode,
    message: string = ANALYZE_ERRORS[code].message,
  ) {
    super(message);
  }
}

const invalid = (message?: string) => new RequestError("INVALID_INPUT", message);

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** 화면 검증을 믿지 않고 서버에서 다시 검사한다 (FR-05) */
async function readInput(request: Request): Promise<Input> {
  if (Number(request.headers.get("content-length")) > MAX_BODY) {
    throw new RequestError("TOO_LARGE");
  }
  const form = await request.formData().catch(() => {
    throw invalid();
  });

  const text = form.get("text");
  const images = form.getAll("images");
  const hasText = typeof text === "string" && text !== "";
  if (form.has("file") || hasText === images.length > 0) {
    throw invalid("공지 글이나 이미지 중 하나만 보내 주세요");
  }
  // PDF 쪽 이미지는 브라우저가 쪽을 그려 보낸 것이다. 이 경우만 5장까지 받는다 (D48)
  const source = form.get("source");
  const fromPdf = source === PDF_SOURCE;
  if (source !== null && (!fromPdf || hasText)) throw invalid();

  const noticeDate = form.get("noticeDate");
  if (typeof noticeDate !== "string" || !isDate(noticeDate)) {
    throw invalid("공지 날짜를 확인해 주세요");
  }

  if (hasText) {
    // multipart는 줄바꿈을 CRLF로 보내므로, 화면에서 센 글자 수에 맞춘다
    const unified = text.replace(/\r\n?/g, "\n");
    if (unified.length > TEXT_MAX) throw invalid("5,000자까지 넣을 수 있어요");
    const normalized = normalizeText(unified);
    if (normalized.trim().length < TEXT_MIN) throw invalid("조금 더 긴 공지를 넣어 주세요");
    return { noticeDate, text: normalized };
  }

  if (fromPdf) {
    if (images.length > PDF_IMAGE_MAX_COUNT) throw invalid(FILE_MESSAGES.scanPages);
  } else if (images.length > IMAGE_MAX_COUNT) {
    throw invalid("최대 3장까지 올릴 수 있어요");
  }
  const files = images.map((image) => {
    if (
      typeof image === "string" ||
      image.size === 0 ||
      !IMAGE_TYPES.includes(image.type as ImageType)
    ) {
      throw invalid("PNG, JPG, WEBP 파일만 올릴 수 있어요");
    }
    if (image.size > IMAGE_MAX_BYTES) throw new RequestError("TOO_LARGE");
    return image;
  });
  if (fromPdf && files.reduce((sum, file) => sum + file.size, 0) > PDF_IMAGES_MAX_BYTES) {
    throw new RequestError("TOO_LARGE", "쪽 이미지가 너무 커요. 쪽 수를 줄여서 던져 주세요");
  }
  return { noticeDate, images: files };
}

function errorResponse(code: AnalyzeErrorCode, message: string, retryAfter?: number): Response {
  const body: AnalyzeErrorBody = { code, message, ...(retryAfter && { retryAfter }) };
  return Response.json(body, {
    status: ANALYZE_ERRORS[code].status,
    headers: retryAfter ? { "Retry-After": String(retryAfter) } : undefined,
  });
}

/** 글자 읽기는 AI 오류·스키마 실패를 한 번만 다시 시도한다. 시간이 다 됐으면 그만둔다 (FR-12) */
async function withRetry<T>(signal: AbortSignal, call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (signal.aborted || error instanceof AiTimeoutError || error instanceof AiTruncatedError) {
      throw error;
    }
    return call();
  }
}

const toImageInput = async (file: File): Promise<ImageInput> => ({
  data: Buffer.from(await file.arrayBuffer()).toString("base64"),
  mediaType: file.type as ImageType,
});

async function analyze(
  input: Input,
  signal: AbortSignal,
  emit: (event: AnalyzeEvent) => void,
): Promise<{ chars: number; via: ExtractVia }> {
  emit({ stage: "read" });
  let rawText: string;
  if ("text" in input) {
    rawText = input.text;
  } else {
    const images = await Promise.all(input.images.map(toImageInput));
    rawText = normalizeText(await withRetry(signal, () => transcribe(images, signal)));
    if (rawText.replace(/^---$/gm, "").trim().length < MIN_TRANSCRIPT) {
      throw new RequestError("NO_TEXT_FOUND");
    }
  }

  emit({ stage: "extract" });
  // 재시도는 extractWithFallback 안에서 한다 (재요청 → 대체 모델)
  const { result: ai, via } = await extractWithFallback(rawText, input.noticeDate, signal);

  emit({ stage: "verify" });
  const items = postProcess(ai, rawText, input.noticeDate, () => nanoid(10));
  const title = truncate(ai.title.trim(), MAX_TITLE).value;
  emit({ stage: "done", result: { rawText, title, items, isNotice: ai.is_notice } });
  return { chars: rawText.length, via };
}

function errorCode(error: unknown, deadline: AbortSignal): AnalyzeErrorCode {
  if (error instanceof RequestError) return error.code;
  if (error instanceof AiTruncatedError) return error.code;
  if (deadline.aborted || error instanceof AiTimeoutError) return "AI_TIMEOUT";
  return "AI_FAILED";
}

/** 로그에는 본문 대신 글자 수·처리 시간·성공 여부만 남긴다 */
function log(entry: Record<string, unknown>) {
  console.info(JSON.stringify({ event: "analyze", ...entry }));
}

function stream(input: Input, requestSignal: AbortSignal): Response {
  const started = Date.now();
  const cancelled = new AbortController();
  // 45초는 재시도를 포함한 요청 전체의 제한이다 (D20)
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  const signal = AbortSignal.any([deadline, requestSignal, cancelled.signal]);
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: AnalyzeEvent) => {
        if (!cancelled.signal.aborted) {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        }
      };
      const entry = {
        chars: "text" in input ? input.text.length : 0,
        images: "images" in input ? input.images.length : 0,
      };
      try {
        const { chars, via } = await analyze(input, signal, emit);
        entry.chars = chars;
        // via: 어떤 경로로 성공했는지 (primary · followup · fallback)
        log({ ok: true, via, ...entry, ms: Date.now() - started });
      } catch (error) {
        const code = errorCode(error, deadline);
        emit({ stage: "error", code, ...ANALYZE_ERRORS[code] });
        // 원인은 이름과 상태만: 메시지에는 본문이 섞일 수 있다
        const cause = error instanceof Error ? (error.cause as { status?: number }) : undefined;
        log({
          ok: false,
          code,
          error: error instanceof Error ? error.name : "unknown",
          ...(cause?.status && { upstream: cause.status }),
          ...entry,
          ms: Date.now() - started,
        });
      } finally {
        if (!cancelled.signal.aborted) controller.close();
      }
    },
    cancel() {
      cancelled.abort();
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  // Vercel은 x-forwarded-for 첫 값에 접속 IP를 넣는다
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const wait = checkRate(ip);
  if (wait > 0) return errorResponse("RATE_LIMITED", `${wait}초 후 다시 시도해 주세요`, wait);

  try {
    return stream(await readInput(request), request.signal);
  } catch (error) {
    if (error instanceof RequestError) return errorResponse(error.code, error.message);
    throw error;
  }
}
