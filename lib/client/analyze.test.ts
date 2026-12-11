import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeEvent, AnalyzeResult } from "@/lib/ai/protocol";
import { AnalyzeCancelled, AnalyzeFailure, analyze } from "./analyze";

const result: AnalyzeResult = { rawText: "원문", title: "제목", items: [], isNotice: true };

const lines = (events: AnalyzeEvent[]) => events.map((e) => JSON.stringify(e) + "\n").join("");

/** 조각을 하나씩 흘려 보내는 NDJSON 응답 */
function streamed(chunks: string[], init: ResponseInit = { status: 200 }) {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    }),
    init,
  );
}

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
afterEach(() => fetchMock.mockReset());

const input = { text: "공지 글".repeat(10), noticeDate: "2026-12-09" } as const;

describe("analyze", () => {
  it("단계 이벤트를 순서대로 알리고 결과를 돌려준다", async () => {
    fetchMock.mockResolvedValue(
      streamed([lines([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result }])]),
    );
    const stages: string[] = [];
    await expect(analyze(input, { onStage: (s) => stages.push(s) })).resolves.toEqual(result);
    expect(stages).toEqual(["read", "extract", "verify"]);
  });

  it("줄이 조각 사이에서 끊겨 와도 읽는다", async () => {
    const all = lines([{ stage: "read" }, { stage: "done", result }]);
    fetchMock.mockResolvedValue(streamed([all.slice(0, 7), all.slice(7, 30), all.slice(30)]));
    await expect(analyze(input)).resolves.toEqual(result);
  });

  it("텍스트는 text·noticeDate를, 이미지는 images를 순서대로 보낸다", async () => {
    fetchMock.mockImplementation(async () => streamed([lines([{ stage: "done", result }])]));
    await analyze(input);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/analyze");
    expect(init.method).toBe("POST");
    expect((init.body as FormData).get("text")).toBe(input.text);
    expect((init.body as FormData).get("noticeDate")).toBe("2026-12-09");
    expect((init.body as FormData).has("images")).toBe(false);

    const a = new File(["a"], "a.jpg", { type: "image/jpeg" });
    const b = new File(["b"], "b.jpg", { type: "image/jpeg" });
    await analyze({ images: [a, b], noticeDate: "2026-12-09" });
    const form = fetchMock.mock.calls[1][1].body as FormData;
    expect((form.getAll("images") as File[]).map((f) => f.name)).toEqual(["a.jpg", "b.jpg"]);
    expect(form.has("text")).toBe(false);
    expect(form.has("source")).toBe(false);
  });

  it("PDF 쪽 이미지는 source=pdf를 함께 보낸다 (D48)", async () => {
    fetchMock.mockImplementation(async () => streamed([lines([{ stage: "done", result }])]));
    const page = new File(["a"], "page-1.jpg", { type: "image/jpeg" });
    await analyze({ images: [page], noticeDate: "2026-12-09", source: "pdf" });
    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get("source")).toBe("pdf");
    expect((form.getAll("images") as File[]).map((f) => f.name)).toEqual(["page-1.jpg"]);
  });

  it("스트림의 error 줄은 message를 그대로 오류로 낸다 (D18)", async () => {
    for (const [code, status, message] of [
      ["TOO_MANY_ITEMS", 422, "공지가 길어서 한 번에 정리하지 못했어요. 나눠서 추가해 보세요"],
      ["TEXT_TOO_LONG", 422, "이미지에 글자가 너무 많아요. 나눠서 캡처해 추가해 보세요"],
      ["AI_FAILED", 502, "AI가 잠시 응답하지 않아요. 다시 시도해 주세요"],
    ] as const) {
      fetchMock.mockResolvedValueOnce(streamed([lines([{ stage: "read" }, { stage: "error", status, code, message }])]));
      const error = await analyze(input).catch((e) => e);
      expect(error).toBeInstanceOf(AnalyzeFailure);
      expect(error).toMatchObject({ message, code, status });
    }
  });

  it("시작 전 오류(HTTP 상태)도 message를 그대로 낸다", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ code: "RATE_LIMITED", message: "12초 후 다시 시도해 주세요", retryAfter: 12 }, { status: 429 }),
    );
    const error = await analyze(input).catch((e) => e);
    expect(error).toMatchObject({ message: "12초 후 다시 시도해 주세요", code: "RATE_LIMITED", status: 429, retryAfter: 12 });
  });

  it("본문을 읽을 수 없는 오류 응답은 일반 문구", async () => {
    fetchMock.mockResolvedValue(new Response("<html>", { status: 500 }));
    await expect(analyze(input)).rejects.toThrow("문제가 생겼어요. 잠시 후 다시 시도해 주세요");
  });

  it("네트워크가 끊기면 연결 확인 문구", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(analyze(input)).rejects.toThrow("인터넷 연결을 확인하고 다시 시도해 주세요");
  });

  it("done 없이 스트림이 끝나면 오류", async () => {
    fetchMock.mockResolvedValue(streamed([lines([{ stage: "read" }, { stage: "extract" }])]));
    await expect(analyze(input)).rejects.toBeInstanceOf(AnalyzeFailure);
  });

  it("취소하면 AnalyzeCancelled", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) => {
          init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const pending = analyze(input, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toBeInstanceOf(AnalyzeCancelled);
  });
});
