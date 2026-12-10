// /api/chat의 요청 제한·응답 형식. 서버와 화면이 함께 쓴다(서버 전용 코드를 넣지 않는다).
import { z } from "zod";
import type { ChatAnswer } from "@/lib/core/chat";

export const QUESTION_MAX = 200;
export const HISTORY_TURNS = 10;
export const HISTORY_TEXT_MAX = 500;
export const ITEMS_MAX = 1000;
export const NOTICES_MAX = 3;
export const NOTICE_CHARS_MAX = 30_000; // 요청 한 번에 싣는 원문 글자 수의 합 (한글 약 90KB)
/** Vercel 요청 본문 4.5MB 제한보다 한참 아래 (docs/DEPLOY.md) */
export const BODY_MAX_BYTES = 1024 * 1024;
export const MAX_TOOL_CALLS = 3;

const itemType = z.enum(["deadline", "todo", "risk", "dont"]);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const itemLiteSchema = z.object({
  id: z.string().min(1).max(64),
  noticeId: z.string().min(1).max(64),
  noticeTitle: z.string().max(200),
  type: itemType,
  text: z.string().max(300),
  due: z.object({ date, time: z.string().regex(/^\d{2}:\d{2}$/).optional() }).optional(),
  done: z.boolean(),
  facts: z.array(z.object({ label: z.string().max(100), value: z.string().max(300) })).max(10),
});

export const chatRequestSchema = z.object({
  question: z.string().trim().min(1).max(QUESTION_MAX),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(HISTORY_TEXT_MAX) }))
    .max(HISTORY_TURNS * 2)
    .default([]),
  /** 게스트만: 항목 요약. 회원은 서버가 DB에서 읽는다 (STEP 10) */
  items: z.array(itemLiteSchema).max(ITEMS_MAX).optional(),
  /** 게스트만: 질문과 가까운 공지의 원문 (get_notice가 돌려준다) */
  notices: z
    .array(z.object({ id: z.string().min(1).max(64), rawText: z.string().max(NOTICE_CHARS_MAX) }))
    .max(NOTICES_MAX)
    .optional(),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatMessage = ChatRequest["history"][number];

export const CHAT_ERRORS = {
  INVALID_INPUT: { status: 400, message: "질문을 확인해 주세요" },
  TOO_LARGE: { status: 413, message: "한 번에 보낼 수 있는 양을 넘었어요. 질문을 줄여 보세요" },
  RATE_LIMITED: { status: 429, message: "오늘은 질문을 다 썼어요. 내일 다시 물어봐 주세요" },
  AI_FAILED: { status: 502, message: "AI가 잠시 응답하지 않아요. 다시 시도해 주세요" },
  AI_TIMEOUT: { status: 504, message: "시간이 너무 오래 걸렸어요. 질문을 짧게 해 보세요" },
} as const;
export type ChatErrorCode = keyof typeof CHAT_ERRORS;

export interface ChatErrorBody {
  code: ChatErrorCode;
  message: string;
  retryAfter?: number;
}

/** NDJSON 한 줄. 마지막 줄은 done 또는 error */
export type ChatEvent =
  | { stage: "search" | "answer" }
  | { stage: "done"; result: ChatAnswer }
  | { stage: "error"; status: number; code: ChatErrorCode; message: string };
