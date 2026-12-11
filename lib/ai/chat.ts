// 챗봇: tool use로 항목을 찾아 답한다 (FR-36·37). 서버에서만 쓴다.
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { MAX_TOOL_CALLS, type ChatMessage } from "@/lib/chat/protocol";
import type { ChatDataSource } from "@/lib/chat/source";
import {
  describeToday,
  searchItems,
  refuseWithoutEvidence,
  settleAnswer,
  verifyAnswer,
  type ChatAnswer,
  type ItemLite,
  type RawAnswer,
  type VerifiedAnswer,
} from "@/lib/core/chat";
import { chatSystemPrompt, regenerationHint } from "./chatPrompt";
import { AiError, AiSchemaError, AiTimeoutError, send } from "./client";

const CHAT_MAX_TOKENS = 1500;
const DEFAULT_FALLBACK_MODEL = "claude-haiku-5-5";
const ANSWER_REQUEST = "answer 도구로 답해 줘";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const searchInput = z.object({
  from: date.optional(),
  to: date.optional(),
  types: z.array(z.enum(["deadline", "todo", "risk", "dont"])).optional(),
  keyword: z.string().max(100).optional(),
  done: z.boolean().optional(),
});
const noticeInput = z.object({ id: z.string().min(1) });
const answerInput = z.object({
  text: z.string().min(1).max(600),
  item_ids: z.array(z.string()).max(30),
  citations: z.array(z.object({ notice_id: z.string(), quote: z.string() })).max(5),
  /** 질문이 기간을 물었는지 주제를 물었는지 (D40). 빠지면 주제로 본다 = '참고' 카드를 허용하지 않는다 */
  query_kind: z.enum(["period", "topic"]).default("topic"),
  /** '참고'로 붙인 카드의 id. 없으면 빈 문자열 */
  reference_id: z.string().default(""),
});

const SEARCH_TOOL: Anthropic.Tool = {
  name: "search_items",
  description: "저장된 항목을 조건으로 찾는다. 모든 조건은 선택이고, 기간을 주면 날짜 있는 항목만 날짜순으로 나온다.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      from: { type: "string", description: "시작 날짜 YYYY-MM-DD (포함)" },
      to: { type: "string", description: "끝 날짜 YYYY-MM-DD (포함)" },
      types: { type: "array", items: { type: "string", enum: ["deadline", "todo", "risk", "dont"] } },
      keyword: { type: "string", description: "문장·공지 제목·핵심 정보에서 찾을 낱말" },
      done: { type: "boolean", description: "true면 끝낸 것만, false면 안 끝낸 것만" },
    },
  },
};
const NOTICE_TOOL: Anthropic.Tool = {
  name: "get_notice",
  description: "공지 원문을 읽는다. 항목의 noticeId를 id로 넣는다.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    properties: { id: { type: "string" } },
    required: ["id"],
  },
};
const ANSWER_TOOL: Anthropic.Tool = {
  name: "answer",
  description: "사용자에게 보여 줄 최종 답. 답은 항상 이 도구로 낸다.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      text: { type: "string" },
      item_ids: { type: "array", items: { type: "string" } },
      citations: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: { notice_id: { type: "string" }, quote: { type: "string" } },
          required: ["notice_id", "quote"],
        },
      },
      query_kind: {
        type: "string",
        enum: ["period", "topic"],
        description: "질문이 기간(이번 주·내일·다음 달·12월 등)을 물으면 period, 주제(시험 언제야?)를 물으면 topic",
      },
      reference_id: {
        type: "string",
        description: "'참고'로 붙인 카드의 id. 참고 카드가 없으면 빈 문자열",
      },
    },
    required: ["text", "item_ids", "citations", "query_kind", "reference_id"],
  },
};

export type ChatStage = "search" | "answer";

interface RunOptions {
  question: string;
  history: ChatMessage[];
  source: ChatDataSource;
  items: ItemLite[];
  now: Date;
  signal?: AbortSignal;
  model?: string;
  onStage?: (stage: ChatStage) => void;
}

interface RunResult {
  answer: RawAnswer;
  /** 이번 대화에서 get_notice로 실제로 읽은 원문. 인용은 이 안에서만 확인한다 */
  read: { id: string; rawText: string }[];
}

const asJson = (value: unknown) => JSON.stringify(value);

async function runTool(
  block: Anthropic.ToolUseBlock,
  options: RunOptions,
  read: Map<string, string>,
): Promise<Anthropic.ToolResultBlockParam> {
  const fail = (message: string): Anthropic.ToolResultBlockParam => ({
    type: "tool_result",
    tool_use_id: block.id,
    is_error: true,
    content: message,
  });
  if (block.name === "search_items") {
    const parsed = searchInput.safeParse(block.input);
    if (!parsed.success) return fail("조건 형식이 달라요");
    const found = searchItems(options.items, parsed.data);
    return { type: "tool_result", tool_use_id: block.id, content: asJson({ count: found.length, items: found }) };
  }
  if (block.name === "get_notice") {
    const parsed = noticeInput.safeParse(block.input);
    if (!parsed.success) return fail("id가 필요해요");
    const rawText = await options.source.notice(parsed.data.id);
    if (rawText === null) return fail("이 공지의 원문은 읽을 수 없어요. 항목 문장과 핵심 정보로 답해 주세요");
    read.set(parsed.data.id, rawText);
    return { type: "tool_result", tool_use_id: block.id, content: asJson({ id: parsed.data.id, rawText }) };
  }
  return fail("알 수 없는 도구예요");
}

/** 한 모델로 대화를 끝까지 돌린다. 도구 호출은 모두 합쳐 MAX_TOOL_CALLS번 */
async function run(options: RunOptions): Promise<RunResult> {
  const messages: Anthropic.MessageParam[] = [
    ...options.history.map((m) => ({ role: m.role, content: m.text })),
    { role: "user", content: options.question },
  ];
  const read = new Map<string, string>();
  const system = chatSystemPrompt(options.now);
  let calls = 0;
  let nudged = false;

  for (let turn = 0; turn < MAX_TOOL_CALLS + 3; turn++) {
    const message = await send(
      {
        max_tokens: CHAT_MAX_TOKENS,
        system,
        messages,
        // 도구 호출을 다 쓰면 answer만 남긴다
        tools: calls < MAX_TOOL_CALLS ? [SEARCH_TOOL, NOTICE_TOOL, ANSWER_TOOL] : [ANSWER_TOOL],
        // 이 모델은 도구 강제(tool·any)를 받지 않는다 (D19)
        tool_choice: { type: "auto" },
      },
      options.signal,
      options.model,
    );
    if (message.stop_reason === "max_tokens") throw new AiSchemaError("stop_reason: max_tokens");

    const uses = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    const final = uses.find((b) => b.name === "answer");
    if (final) {
      options.onStage?.("answer");
      const parsed = answerInput.safeParse(final.input);
      if (!parsed.success) throw new AiSchemaError("답변 형식이 달라요", { cause: parsed.error });
      return { answer: parsed.data, read: [...read].map(([id, rawText]) => ({ id, rawText })) };
    }

    if (uses.length === 0) {
      // 글로만 답했다: 한 번은 answer 도구로 답해 달라고 이어 부탁한다
      if (nudged) throw new AiSchemaError("answer를 부르지 않았어요");
      nudged = true;
      const said = message.content.flatMap((b) =>
        b.type === "text" && b.text.trim() ? [{ type: "text" as const, text: b.text }] : [],
      );
      if (said.length > 0) messages.push({ role: "assistant", content: said });
      messages.push({ role: "user", content: said.length > 0 ? ANSWER_REQUEST : `${options.question}\n\n${ANSWER_REQUEST}` });
      continue;
    }

    options.onStage?.("search");
    messages.push({ role: "assistant", content: message.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of uses) {
      if (calls >= MAX_TOOL_CALLS) {
        results.push({
          type: "tool_result",
          tool_use_id: block.id,
          is_error: true,
          content: "도구 호출 한도를 넘었어요. 지금까지 본 것으로 answer 도구로 답해 주세요",
        });
        continue;
      }
      calls++;
      results.push(await runTool(block, options, read));
    }
    messages.push({ role: "user", content: results });
  }
  throw new AiSchemaError("도구 호출이 끝나지 않았어요");
}

/** 기본 모델 → 실패하면 대체 모델 한 번 (D27). 시간 초과는 바로 던진다 */
async function runWithFallback(options: RunOptions): Promise<RunResult> {
  try {
    return await run(options);
  } catch (error) {
    if (options.signal?.aborted || error instanceof AiTimeoutError) throw error;
  }
  return run({ ...options, model: process.env.ANTHROPIC_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL });
}

export interface AnswerOptions {
  question: string;
  history: ChatMessage[];
  source: ChatDataSource;
  now: Date;
  signal?: AbortSignal;
  onStage?: (stage: ChatStage) => void;
}

/**
 * 질문 하나에 답한다: AI → 코드 검증(FR-37) → 날짜가 다르면 1회 다시 → 그래도 다르면 문장 대체.
 * 돌려주는 값은 검증을 마친 것뿐이다. 카드의 날짜·문장은 화면이 저장된 데이터로 그린다.
 */
export async function answerQuestion(options: AnswerOptions): Promise<{ answer: ChatAnswer; regenerated: boolean; refused: boolean }> {
  const items = await options.source.items();
  const attempt = async (hint = ""): Promise<VerifiedAnswer> => {
    const { answer, read } = await runWithFallback({ ...options, items, question: options.question + hint });
    return verifyAnswer(answer, items, read, describeToday(options.now).date);
  };

  let verified = await attempt();
  let regenerated = false;
  if (verified.badDates.length > 0) {
    regenerated = true;
    try {
      verified = await attempt(regenerationHint(verified.badDates));
    } catch (error) {
      // 다시 만들지 못하면 처음 답의 카드는 살리고 문장만 바꾼다
      if (!(error instanceof AiError)) throw error;
    }
  }
  const { answer, replaced } = refuseWithoutEvidence(settleAnswer(verified)); // D55
  return { answer, regenerated, refused: replaced };
}
