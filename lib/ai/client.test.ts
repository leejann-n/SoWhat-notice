// @vitest-environment node
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AiError,
  AiSchemaError,
  AiTimeoutError,
  AiTruncatedError,
  extract,
  transcribe,
} from "./client";
import { EXAMPLE_OUTPUT, SYSTEM_PROMPT } from "./prompt";

const create = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const { default: Real } = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  class Mock {
    static APIConnectionTimeoutError = Real.APIConnectionTimeoutError;
    static APIError = Real.APIError;
    messages = { create };
  }
  return { default: Mock };
});

const toolReply = (input: unknown, over: object = {}) => ({
  stop_reason: "tool_use",
  content: [{ type: "tool_use", id: "t1", name: "save_items", input }],
  ...over,
});
const textReply = (text: string, over: object = {}) => ({
  stop_reason: "end_turn",
  content: [{ type: "text", text }],
  ...over,
});

beforeEach(() => {
  create.mockReset();
  vi.stubEnv("ANTHROPIC_MODEL", "claude-sonnet-5-5");
});
afterEach(() => vi.unstubAllEnvs());

describe("extract", () => {
  it("save_items 도구를 auto로 보내고 결과를 Zod로 검사해 돌려준다", async () => {
    create.mockResolvedValue(toolReply(EXAMPLE_OUTPUT));
    const result = await extract("원문", "2026-12-09");

    expect(result.items).toHaveLength(7);
    const [body] = create.mock.calls[0];
    expect(body).toMatchObject({
      model: "claude-sonnet-5-5",
      max_tokens: 4000,
      system: SYSTEM_PROMPT,
      tool_choice: { type: "auto", disable_parallel_tool_use: true },
      thinking: { type: "between_tools" },
    });
    expect(body.tools).toHaveLength(1);
    expect(body.tools[0]).toMatchObject({ name: "save_items", strict: true });
  });

  it("도구 스키마는 strict 모드가 받는 모양이다", async () => {
    create.mockResolvedValue(toolReply(EXAMPLE_OUTPUT));
    await extract("원문", "2026-12-09");
    const schema = create.mock.calls[0][0].tools[0].input_schema;

    const walk = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!node || typeof node !== "object") return;
      const record = node as Record<string, unknown>;
      expect(Array.isArray(record.type)).toBe(false);
      if (record.type === "object") expect(record.additionalProperties).toBe(false);
      Object.values(record).forEach(walk);
    };
    walk(schema);
    expect(JSON.stringify(schema)).not.toMatch(/minLength|\$schema|"default"/);
    expect(schema.required).toEqual(["is_notice", "title", "items"]);
  });

  it("claude-haiku-5-5는 thinking을 disabled로 끈다 (D26)", async () => {
    vi.stubEnv("ANTHROPIC_MODEL", "claude-haiku-5-5");
    create.mockResolvedValue(toolReply(EXAMPLE_OUTPUT));
    await extract("원문", "2026-12-09");
    expect(create.mock.calls[0][0].thinking).toEqual({ type: "disabled" });
  });

  it("다른 모델에는 thinking 설정을 보내지 않는다", async () => {
    vi.stubEnv("ANTHROPIC_MODEL", "claude-other");
    create.mockResolvedValue(toolReply(EXAMPLE_OUTPUT));
    await extract("원문", "2026-12-09");
    expect(create.mock.calls[0][0]).not.toHaveProperty("thinking");
  });

  it.each([
    ["save_items를 부르지 않고 끝남", textReply("정리해 드릴게요")],
    ["형식이 틀린 입력", toolReply({ is_notice: "yes" })],
    ["거절", textReply("", { stop_reason: "refusal" })],
  ])("%s → 스키마 실패", async (_, reply) => {
    create.mockResolvedValue(reply);
    await expect(extract("원문", "2026-12-09")).rejects.toBeInstanceOf(AiSchemaError);
  });

  it("max_tokens로 잘리면 AiTruncatedError", async () => {
    create.mockResolvedValue(toolReply(EXAMPLE_OUTPUT, { stop_reason: "max_tokens" }));
    await expect(extract("원문", "2026-12-09")).rejects.toBeInstanceOf(AiTruncatedError);
  });

  it("SDK 시간 초과와 중단 신호는 AiTimeoutError", async () => {
    create.mockRejectedValueOnce(new Anthropic.APIConnectionTimeoutError());
    await expect(extract("원문", "2026-12-09")).rejects.toBeInstanceOf(AiTimeoutError);

    create.mockRejectedValueOnce(new Error("aborted"));
    await expect(extract("원문", "2026-12-09", AbortSignal.abort())).rejects.toBeInstanceOf(
      AiTimeoutError,
    );
  });

  it("그 밖의 SDK 오류는 AiError, 모델 이름이 없어도 AiError", async () => {
    create.mockRejectedValueOnce(new Error("boom"));
    await expect(extract("원문", "2026-12-09")).rejects.toBeInstanceOf(AiError);
    vi.stubEnv("ANTHROPIC_MODEL", "");
    await expect(extract("원문", "2026-12-09")).rejects.toBeInstanceOf(AiError);
  });
});

describe("transcribe", () => {
  const images = [
    { data: "AAA", mediaType: "image/png" as const },
    { data: "BBB", mediaType: "image/jpeg" as const },
  ];

  it("장마다 받아 적고 올린 순서대로 '---'로 잇는다", async () => {
    create.mockResolvedValueOnce(textReply("첫 장")).mockResolvedValueOnce(textReply("둘째 장"));
    expect(await transcribe(images)).toBe("첫 장\n---\n둘째 장");

    const [body] = create.mock.calls[0];
    expect(body.max_tokens).toBe(4000);
    expect(body.system).toContain("요약하거나 고치지 않고");
    expect(body.messages[0].content[0]).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/png", data: "AAA" },
    });
  });

  it("글자가 없는 장은 빼고 잇는다", async () => {
    create.mockResolvedValueOnce(textReply("")).mockResolvedValueOnce(textReply("둘째 장"));
    expect(await transcribe(images)).toBe("둘째 장");
  });

  it("한 장이라도 잘리면 일부만 쓰지 않고 AiTruncatedError", async () => {
    create
      .mockResolvedValueOnce(textReply("첫 장"))
      .mockResolvedValueOnce(textReply("앞부분", { stop_reason: "max_tokens" }));
    await expect(transcribe(images)).rejects.toBeInstanceOf(AiTruncatedError);
  });
});
