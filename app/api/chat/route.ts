// POST /api/chat — 쭉이에게 묻기 (PRD API 명세, FR-36·37)
import { answerQuestion } from "@/lib/ai/chat";
import { AiTimeoutError, TIMEOUT_MS } from "@/lib/ai/client";
import {
  BODY_MAX_BYTES,
  CHAT_ERRORS,
  chatRequestSchema,
  NOTICE_CHARS_MAX,
  type ChatErrorBody,
  type ChatErrorCode,
  type ChatEvent,
  type ChatRequest,
} from "@/lib/chat/protocol";
import { createMemberSourceFactory } from "@/lib/chat/memberSource";
import { guestSource, type ChatDataSource, type MemberSourceFactory } from "@/lib/chat/source";
import { createSupabaseDb } from "@/lib/store/supabaseDb";
import { getServerClient } from "@/lib/supabase/server";
import { CHAT_LIMITS, createRateLimiter } from "@/lib/server/rateLimit";

export const maxDuration = 60;

const checkRate = createRateLimiter(CHAT_LIMITS);

class RequestError extends Error {
  constructor(readonly code: ChatErrorCode) {
    super(CHAT_ERRORS[code].message);
  }
}

function errorResponse(code: ChatErrorCode, message: string = CHAT_ERRORS[code].message, retryAfter?: number): Response {
  const body: ChatErrorBody = { code, message, ...(retryAfter && { retryAfter }) };
  return Response.json(body, {
    status: CHAT_ERRORS[code].status,
    headers: retryAfter ? { "Retry-After": String(retryAfter) } : undefined,
  });
}

async function readRequest(request: Request): Promise<ChatRequest> {
  if (Number(request.headers.get("content-length")) > BODY_MAX_BYTES) throw new RequestError("TOO_LARGE");
  const text = await request.text();
  if (text.length > BODY_MAX_BYTES) throw new RequestError("TOO_LARGE");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new RequestError("INVALID_INPUT");
  }
  const parsed = chatRequestSchema.safeParse(json);
  if (!parsed.success) throw new RequestError("INVALID_INPUT");
  const chars = (parsed.data.notices ?? []).reduce((sum, n) => sum + n.rawText.length, 0);
  if (chars > NOTICE_CHARS_MAX) throw new RequestError("TOO_LARGE");
  return parsed.data;
}

const memberSource: MemberSourceFactory = createMemberSourceFactory(
  async (userId) => createSupabaseDb(await getServerClient(), userId),
);

/** 로그인한 사용자 id. 로그인 설정이 없거나 세션이 없으면 null(게스트) */
async function currentUserId(): Promise<string | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  try {
    const { data } = await (await getServerClient()).auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

function errorCode(error: unknown, deadline: AbortSignal): ChatErrorCode {
  if (deadline.aborted || error instanceof AiTimeoutError) return "AI_TIMEOUT";
  return "AI_FAILED";
}

/** 로그에는 질문·답 대신 글자 수·처리 시간·성공 여부만 남긴다. 대화는 저장하지 않는다 */
function log(entry: Record<string, unknown>) {
  console.info(JSON.stringify({ event: "chat", ...entry }));
}

function stream(body: ChatRequest, source: ChatDataSource, requestSignal: AbortSignal): Response {
  const started = Date.now();
  const cancelled = new AbortController();
  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  const signal = AbortSignal.any([deadline, requestSignal, cancelled.signal]);
  const encoder = new TextEncoder();

  const out = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: ChatEvent) => {
        if (!cancelled.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      const entry = { chars: body.question.length, turns: body.history.length / 2, items: body.items?.length ?? 0 };
      try {
        const { answer, regenerated, refused } = await answerQuestion({
          question: body.question,
          history: body.history,
          source,
          now: new Date(),
          signal,
          onStage: (stage) => emit({ stage }),
        });
        emit({ stage: "done", result: answer });
        if (refused) console.info("[chat] 근거 없음 → 거절 문구로 대체"); // 질문·답 내용은 남기지 않는다
        log({
          ok: true,
          regenerated,
          cards: answer.item_ids.length,
          citations: answer.citations.length,
          ...entry,
          ms: Date.now() - started,
        });
      } catch (error) {
        const code = errorCode(error, deadline);
        emit({ stage: "error", code, ...CHAT_ERRORS[code] });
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

  return new Response(out, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request): Promise<Response> {
  const userId = await currentUserId();
  // 회원은 계정 기준으로, 게스트는 IP 기준으로 하루 횟수를 센다
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const wait = checkRate(userId ? `user:${userId}` : ip);
  if (wait > 0) return errorResponse("RATE_LIMITED", undefined, wait);

  try {
    const body = await readRequest(request);
    // 회원: 요청에 실려 온 항목·원문은 믿지 않고 서버가 DB에서 읽는다
    const source = userId ? await memberSource(userId) : guestSource(body);
    return stream(body, source, request.signal);
  } catch (error) {
    if (error instanceof RequestError) return errorResponse(error.code);
    throw error;
  }
}
