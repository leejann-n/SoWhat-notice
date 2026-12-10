import { afterEach, describe, expect, it, vi } from "vitest";
import { BODY_MAX_BYTES, ITEMS_MAX } from "@/lib/chat/protocol";
import type { Item, Notice } from "@/lib/core/types";
import { askChat, buildChatRequest, ChatCancelled, ChatFailure } from "./chat";

const item = (id: string, over: Partial<Item> = {}): Item => ({
  id,
  type: "todo",
  text: `할 일 ${id}`,
  evidence: null,
  needsReview: false,
  reviewReasons: [],
  origin: "ai",
  done: false,
  memo: { links: [], facts: [] },
  ...over,
});
const notice = (id: string, title: string, items: Item[], rawText = "원문", createdAt = "2026-12-09T01:00:00.000Z"): Notice => ({
  id, title, rawText, noticeDate: "2026-12-09", items, createdAt, updatedAt: createdAt, source: "text",
});

describe("buildChatRequest", () => {
  it("항목 요약은 모두, 원문은 질문과 가까운 공지만 싣는다", () => {
    const a = notice("a", "송년회 안내", [item("a1")], "송년회는 합정에서 해요");
    const b = notice("b", "특강 안내", [item("b1")], "특강은 3층에서 해요");
    const request = buildChatRequest([a, b], "특강 어디서 해?", []);
    expect(request.items?.map((i) => i.id).sort()).toEqual(["a1", "b1"]);
    expect(request.notices).toEqual([{ id: "b", rawText: "특강은 3층에서 해요" }]);
  });

  it("history는 최근 20개(10턴)까지, 긴 말은 500자로 자른다", () => {
    const history = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? ("assistant" as const) : ("user" as const), text: "가".repeat(600) }));
    const request = buildChatRequest([], "질문", history);
    expect(request.history).toHaveLength(20);
    expect(request.history[0].text).toHaveLength(500);
  });

  it("항목이 너무 많으면 안 끝낸 것·가까운 마감을 먼저 남기고 상한을 지킨다", () => {
    const many = Array.from({ length: ITEMS_MAX + 50 }, (_, i) =>
      item(`i${i}`, { done: i < 50, text: "가".repeat(60) }),
    );
    const request = buildChatRequest([notice("n", "공지", many)], "질문", []);
    expect(request.items).toHaveLength(ITEMS_MAX);
    expect(request.items?.some((i) => i.done)).toBe(false);
  });

  it("요청 크기가 상한 아래다: 넘으면 원문 → 항목 순으로 줄인다", () => {
    const fat = Array.from({ length: ITEMS_MAX }, (_, i) =>
      item(`i${i}`, {
        text: "가".repeat(60),
        memo: { links: [], facts: Array.from({ length: 6 }, (_, k) => ({ label: `라벨${k}`, value: "나".repeat(150) })) },
      }),
    );
    const request = buildChatRequest([notice("n", "공지", fat, "공지 ".repeat(5000))], "공지", []);
    const bytes = new TextEncoder().encode(JSON.stringify(request)).length;
    expect(bytes).toBeLessThanOrEqual(BODY_MAX_BYTES);
    expect(bytes).toBeLessThan(4.5 * 1024 * 1024);
  });
});

function stream(lines: unknown[], status = 200) {
  const body = lines.map((l) => JSON.stringify(l)).join("\n") + "\n";
  return new Response(body, { status, headers: { "Content-Type": "application/x-ndjson" } });
}
const request = { question: "q", history: [] };

describe("askChat", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("단계를 알리고 done의 결과를 돌려준다", async () => {
    const answer = { text: "네", item_ids: ["a"], citations: [] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(stream([{ stage: "search" }, { stage: "answer" }, { stage: "done", result: answer }])));
    const stages: string[] = [];
    await expect(askChat(request, { onStage: (s) => stages.push(s) })).resolves.toEqual(answer);
    expect(stages).toEqual(["search", "answer"]);
  });

  it("스트림 오류 줄은 message 그대로 ChatFailure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(stream([{ stage: "error", status: 502, code: "AI_FAILED", message: "AI가 잠시 응답하지 않아요" }])));
    await expect(askChat(request)).rejects.toMatchObject({ message: "AI가 잠시 응답하지 않아요", details: { code: "AI_FAILED" } });
  });

  it("429는 서버 문구와 retryAfter", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ code: "RATE_LIMITED", message: "오늘은 질문을 다 썼어요", retryAfter: 100 }, { status: 429 })));
    const error = await askChat(request).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChatFailure);
    expect(error).toMatchObject({ message: "오늘은 질문을 다 썼어요", details: { retryAfter: 100, status: 429 } });
  });

  it("네트워크 실패와 중간에 끊긴 스트림은 안내 문구", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fail")));
    await expect(askChat(request)).rejects.toThrow("인터넷 연결을 확인하고 다시 시도해 주세요");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(stream([{ stage: "search" }])));
    await expect(askChat(request)).rejects.toThrow("답이 중간에 끊겼어요");
  });

  it("취소하면 ChatCancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("x", "AbortError")));
    await expect(askChat(request, { signal: controller.signal })).rejects.toBeInstanceOf(ChatCancelled);
  });
});
