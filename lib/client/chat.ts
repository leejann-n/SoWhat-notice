// /api/chat 호출 (FR-36). 요청을 꾸리고 NDJSON 스트림을 읽어 검증이 끝난 답을 돌려준다.
import { GENERIC_ERROR } from "@/lib/copy";
import {
  BODY_MAX_BYTES,
  HISTORY_TEXT_MAX,
  HISTORY_TURNS,
  ITEMS_MAX,
  NOTICE_CHARS_MAX,
  NOTICES_MAX,
  type ChatErrorBody,
  type ChatErrorCode,
  type ChatEvent,
  type ChatMessage,
  type ChatRequest,
} from "@/lib/chat/protocol";
import { selectRelevantNotices, sortByDue, toItemLites, type ChatAnswer } from "@/lib/core/chat";
import type { Notice } from "@/lib/core/types";

/**
 * 요청 만들기. 항목 요약은 모두 보내고, 원문은 질문과 가까운 공지만 보낸다.
 * 크기가 상한(BODY_MAX_BYTES)을 넘으면 원문 → 오래된 항목 순으로 줄인다.
 */
export function buildChatRequest(notices: Notice[], question: string, history: ChatMessage[]): ChatRequest {
  const turns = history.slice(-HISTORY_TURNS * 2).map((m) => ({ role: m.role, text: m.text.slice(0, HISTORY_TEXT_MAX) }));
  const previousQuestions = turns.filter((m) => m.role === "user").map((m) => m.text);

  // 안 끝낸 것·마감이 가까운 것을 먼저 남긴다
  const all = toItemLites(notices);
  const items = [...sortByDue(all.filter((i) => !i.done)), ...sortByDue(all.filter((i) => i.done))].slice(0, ITEMS_MAX);
  let relevant = selectRelevantNotices(notices, question, previousQuestions, {
    maxNotices: NOTICES_MAX,
    maxChars: NOTICE_CHARS_MAX,
  });

  const build = (): ChatRequest => ({ question, history: turns, items, notices: relevant });
  const bytes = (request: ChatRequest) => new TextEncoder().encode(JSON.stringify(request)).length;
  const limit = Math.floor(BODY_MAX_BYTES * 0.9);
  if (bytes(build()) > limit) relevant = [];
  while (items.length > 0 && bytes(build()) > limit) items.length = Math.floor(items.length * 0.8);
  return build();
}

/** 화면에 message를 그대로 보여 주면 되는 실패 */
export class ChatFailure extends Error {
  constructor(
    message: string,
    readonly details: { code?: ChatErrorCode; status?: number; retryAfter?: number } = {},
  ) {
    super(message);
    this.name = "ChatFailure";
  }
  get code() {
    return this.details.code;
  }
}

/** 사용자가 보내기를 취소했다. 오류로 보여 주지 않는다 */
export class ChatCancelled extends Error {
  constructor() {
    super("cancelled");
    this.name = "ChatCancelled";
  }
}

const OFFLINE = "인터넷 연결을 확인하고 다시 시도해 주세요";
const UNKNOWN = GENERIC_ERROR;
const CUT_OFF = "답이 중간에 끊겼어요. 다시 시도해 주세요";
export type ChatStageName = "search" | "answer";

export async function askChat(
  request: ChatRequest,
  options: { signal?: AbortSignal; onStage?: (stage: ChatStageName) => void } = {},
): Promise<ChatAnswer> {
  const { signal, onStage } = options;
  const aborted = (error: unknown) =>
    (signal?.aborted ?? false) || (error instanceof DOMException && error.name === "AbortError");

  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    if (aborted(error)) throw new ChatCancelled();
    throw new ChatFailure(OFFLINE);
  }

  if (!response.ok) {
    try {
      const body = (await response.json()) as Partial<ChatErrorBody>;
      if (typeof body.message === "string") {
        throw new ChatFailure(body.message, { code: body.code, status: response.status, retryAfter: body.retryAfter });
      }
    } catch (error) {
      if (error instanceof ChatFailure) throw error;
    }
    throw new ChatFailure(UNKNOWN, { status: response.status });
  }
  if (!response.body) throw new ChatFailure(CUT_OFF);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: ChatAnswer | null = null;

  function handle(line: string) {
    if (!line.trim()) return;
    let event: ChatEvent;
    try {
      event = JSON.parse(line) as ChatEvent;
    } catch {
      return;
    }
    if (event.stage === "error") throw new ChatFailure(event.message, { code: event.code, status: event.status });
    if (event.stage === "done") result = event.result;
    else onStage?.(event.stage);
  }

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(handle);
    }
    handle(buffer + decoder.decode());
  } catch (error) {
    if (error instanceof ChatFailure) throw error;
    if (aborted(error)) throw new ChatCancelled();
    throw new ChatFailure(CUT_OFF);
  }
  if (!result) throw new ChatFailure(CUT_OFF);
  return result;
}
