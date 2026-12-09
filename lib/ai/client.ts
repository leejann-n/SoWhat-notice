// Anthropic SDK 래퍼. 서버에서만 쓴다.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { buildUserMessage, SYSTEM_PROMPT, TRANSCRIBE_PROMPT } from "./prompt";
import type { ImageType } from "./protocol";
import { aiResultSchema, type AiResult } from "./schema";

const EXTRACT_MAX_TOKENS = 4000; // D22
const TRANSCRIBE_MAX_TOKENS = 4000; // 이미지 한 장당 (D23)
export const TIMEOUT_MS = 45_000;
const TOOL_NAME = "save_items";
const THINKING_OFF: Record<string, Anthropic.ThinkingConfigParam> = {
  "claude-sonnet-5-5": { type: "between_tools" },
  "claude-haiku-5-5": { type: "disabled" },
};

export class AiError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}
/** 응답이 약속한 모양이 아니다 (도구 미호출·형식 오류·잘림·거절) */
export class AiSchemaError extends AiError {}
/** 모델이 말만 하고 save_items를 부르지 않고 끝났다. 같은 대화에 이어 부탁할 수 있다 */
export class AiNoToolCallError extends AiSchemaError {
  constructor(readonly said: Anthropic.TextBlockParam[]) {
    super("save_items를 부르지 않았어요");
  }
}
export class AiTimeoutError extends AiError {}
/** 응답이 상한에서 잘렸다. 다시 해도 같아서 재시도하지 않는다 */
export class AiTruncatedError extends AiError {
  constructor(readonly code: "TOO_MANY_ITEMS" | "TEXT_TOO_LONG") {
    super(`stop_reason: max_tokens (${code})`);
  }
}

export interface ImageInput {
  data: string; // base64
  mediaType: ImageType;
}

/** strict 도구가 받는 모양으로: 객체는 추가 속성 금지, 타입 배열은 anyOf, 길이 제한은 Zod가 본다 */
function strict(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strict);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "$schema" || key === "minLength" || key === "default") continue;
    out[key] = strict(value);
  }
  if (out.type === "object") out.additionalProperties = false;
  if (Array.isArray(out.type)) {
    out.anyOf = out.type.map((type) => ({ type }));
    delete out.type;
  }
  return out;
}

const SAVE_ITEMS: Anthropic.Tool = {
  name: TOOL_NAME,
  description: "공지에서 뽑은 항목 목록을 저장한다. 분석 결과는 항상 이 도구로 낸다.",
  strict: true,
  input_schema: strict(
    z.toJSONSchema(aiResultSchema, { io: "input" }),
  ) as Anthropic.Tool.InputSchema,
};

const DEFAULT_FALLBACK_MODEL = "claude-haiku-5-5";
const SAVE_REQUEST = "save_items 도구로 결과를 저장해 줘";

export async function send(
  params: Omit<Anthropic.MessageCreateParamsNonStreaming, "model">,
  signal?: AbortSignal,
  model = process.env.ANTHROPIC_MODEL,
): Promise<Anthropic.Message> {
  if (!model) throw new AiError("ANTHROPIC_MODEL이 없어요");

  let message: Anthropic.Message;
  try {
    // 재시도는 라우트에서 한 번만 한다 (FR-12)
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    message = await client.messages.create(
      {
        ...params,
        model,
        // 응답 토큰을 사고에 쓰지 않게 끈다. '끔'의 모양은 모델마다 다르다 (D19, D26)
        ...(THINKING_OFF[model] && { thinking: THINKING_OFF[model] }),
      },
      { signal },
    );
  } catch (error) {
    if (signal?.aborted || error instanceof Anthropic.APIConnectionTimeoutError) {
      throw new AiTimeoutError("AI 응답 시간 초과", { cause: error });
    }
    throw new AiError("AI 호출 실패", { cause: error });
  }

  if (message.stop_reason === "refusal") throw new AiSchemaError("stop_reason: refusal");
  return message;
}

async function callExtract(
  messages: Anthropic.MessageParam[],
  signal: AbortSignal | undefined,
  model?: string,
): Promise<AiResult> {
  const message = await send(
    {
      max_tokens: EXTRACT_MAX_TOKENS,
      system: SYSTEM_PROMPT,
      messages,
      tools: [SAVE_ITEMS],
      // 이 모델은 도구 강제(tool·any)를 받지 않는다 (D19)
      tool_choice: { type: "auto", disable_parallel_tool_use: true },
    },
    signal,
    model,
  );
  if (message.stop_reason === "max_tokens") throw new AiTruncatedError("TOO_MANY_ITEMS");
  const call = message.content.find((b) => b.type === "tool_use" && b.name === TOOL_NAME);
  if (call?.type !== "tool_use") {
    const said = message.content.flatMap((b) =>
      b.type === "text" && b.text.trim() ? [{ type: "text" as const, text: b.text }] : [],
    );
    throw new AiNoToolCallError(said);
  }
  const parsed = aiResultSchema.safeParse(call.input);
  if (!parsed.success) throw new AiSchemaError("형식이 달라요", { cause: parsed.error });
  return parsed.data;
}

const firstMessage = (rawText: string, noticeDate: string): Anthropic.MessageParam => ({
  role: "user",
  content: buildUserMessage(rawText, noticeDate),
});

/** 기본 모델로 한 번 추출한다 */
export async function extract(
  rawText: string,
  noticeDate: string,
  signal?: AbortSignal,
): Promise<AiResult> {
  return callExtract([firstMessage(rawText, noticeDate)], signal);
}

export type ExtractVia = "primary" | "followup" | "fallback";

/**
 * 추출과 FR-12 재시도를 함께 한다. 전체 시간 제한은 signal이 맡는다 (D20·D27).
 * 1) 기본 모델 → 2) save_items를 안 불렀으면 같은 대화에 저장을 부탁 → 3) 그래도 실패하면 대체 모델 한 번.
 * 시간 초과·잘림은 다시 해도 같아서 바로 던진다.
 */
export async function extractWithFallback(
  rawText: string,
  noticeDate: string,
  signal?: AbortSignal,
): Promise<{ result: AiResult; via: ExtractVia }> {
  const first = firstMessage(rawText, noticeDate);
  const giveUp = (error: unknown) =>
    signal?.aborted || error instanceof AiTimeoutError || error instanceof AiTruncatedError;

  try {
    return { result: await callExtract([first], signal), via: "primary" };
  } catch (error) {
    if (giveUp(error)) throw error;
    if (error instanceof AiNoToolCallError) {
      const messages: Anthropic.MessageParam[] = [
        first,
        ...(error.said.length ? [{ role: "assistant" as const, content: error.said }] : []),
        { role: "user", content: SAVE_REQUEST },
      ];
      try {
        return { result: await callExtract(messages, signal), via: "followup" };
      } catch (retryError) {
        if (giveUp(retryError)) throw retryError;
      }
    }
  }
  const fallback = process.env.ANTHROPIC_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;
  return { result: await callExtract([first], signal, fallback), via: "fallback" };
}

/** 장마다 받아 적어 올린 순서대로 '---'로 잇는다 (FR-06) */
export async function transcribe(images: ImageInput[], signal?: AbortSignal): Promise<string> {
  const pages = await Promise.all(
    images.map(async ({ data, mediaType }) => {
      const message = await send(
        {
          max_tokens: TRANSCRIBE_MAX_TOKENS,
          system: TRANSCRIBE_PROMPT,
          messages: [
            {
              role: "user",
              content: [
                { type: "image", source: { type: "base64", media_type: mediaType, data } },
                { type: "text", text: "이 이미지의 글자를 그대로 받아 적어 줘." },
              ],
            },
          ],
        },
        signal,
      );
      // 일부만 읽은 글자로 분석하지 않는다
      if (message.stop_reason === "max_tokens") throw new AiTruncatedError("TEXT_TOO_LONG");
      return message.content
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("")
        .trim();
    }),
  );
  return pages.filter(Boolean).join("\n---\n");
}
