// /api/analyze 호출. NDJSON 스트림을 읽어 단계를 알리고 결과를 돌려준다 (FR-13).
import { GENERIC_ERROR } from "@/lib/copy";
import type { AnalyzeErrorBody, AnalyzeErrorCode, AnalyzeEvent, AnalyzeResult } from "@/lib/ai/protocol";

export type AnalyzeInput =
  | { text: string; noticeDate: string }
  | { images: File[]; noticeDate: string; source?: "pdf" };

export type Stage = "read" | "extract" | "verify";

/** 화면에 message를 그대로 보여 주면 되는 실패 (D18) */
export class AnalyzeFailure extends Error {
  constructor(
    message: string,
    readonly details: { code?: AnalyzeErrorCode; status?: number; retryAfter?: number } = {},
  ) {
    super(message);
    this.name = "AnalyzeFailure";
  }
  get code() {
    return this.details.code;
  }
  get status() {
    return this.details.status;
  }
  get retryAfter() {
    return this.details.retryAfter;
  }
}

/** 사용자가 [취소]했다. 오류로 보여 주지 않는다 */
export class AnalyzeCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "AnalyzeCancelled";
  }
}

const OFFLINE = "인터넷 연결을 확인하고 다시 시도해 주세요";
const UNKNOWN = GENERIC_ERROR;
const CUT_OFF = "분석이 중간에 끊겼어요. 다시 시도해 주세요";

function toForm(input: AnalyzeInput): FormData {
  const form = new FormData();
  form.append("noticeDate", input.noticeDate);
  if ("text" in input) form.append("text", input.text);
  else {
    for (const image of input.images) form.append("images", image);
    if (input.source) form.append("source", input.source); // PDF 쪽 이미지는 5장까지 받는다 (D48)
  }
  return form;
}

async function failureFrom(response: Response): Promise<AnalyzeFailure> {
  try {
    const body = (await response.json()) as Partial<AnalyzeErrorBody>;
    if (typeof body.message === "string") {
      return new AnalyzeFailure(body.message, {
        code: body.code,
        status: response.status,
        retryAfter: body.retryAfter,
      });
    }
  } catch {
    // 본문이 JSON이 아니면 아래 일반 문구
  }
  return new AnalyzeFailure(UNKNOWN, { status: response.status });
}

export async function analyze(
  input: AnalyzeInput,
  options: { signal?: AbortSignal; onStage?: (stage: Stage) => void } = {},
): Promise<AnalyzeResult> {
  const { signal, onStage } = options;
  const cancelled = () => signal?.aborted ?? false;

  let response: Response;
  try {
    response = await fetch("/api/analyze", { method: "POST", body: toForm(input), signal });
  } catch (error) {
    if (cancelled() || (error instanceof DOMException && error.name === "AbortError")) {
      throw new AnalyzeCancelled();
    }
    throw new AnalyzeFailure(OFFLINE);
  }
  if (!response.ok) throw await failureFrom(response);
  if (!response.body) throw new AnalyzeFailure(CUT_OFF);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done: AnalyzeResult | null = null;

  function handle(line: string) {
    if (!line.trim()) return;
    let event: AnalyzeEvent;
    try {
      event = JSON.parse(line) as AnalyzeEvent;
    } catch {
      return;
    }
    if (event.stage === "error") {
      throw new AnalyzeFailure(event.message, { code: event.code, status: event.status });
    }
    if (event.stage === "done") done = event.result;
    else onStage?.(event.stage);
  }

  try {
    for (;;) {
      const { value, done: finished } = await reader.read();
      if (finished) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(handle);
    }
    handle(buffer + decoder.decode());
  } catch (error) {
    if (error instanceof AnalyzeFailure) throw error;
    if (cancelled() || (error instanceof DOMException && error.name === "AbortError")) {
      throw new AnalyzeCancelled();
    }
    throw new AnalyzeFailure(CUT_OFF);
  }

  if (!done) throw new AnalyzeFailure(CUT_OFF);
  return done;
}
