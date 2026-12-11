// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeEvent } from "@/lib/ai/protocol";
import { EXAMPLE_NOTICE, EXAMPLE_OUTPUT } from "@/lib/ai/prompt";
import { POST } from "./route";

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

const ok = {
  stop_reason: "tool_use",
  content: [{ type: "tool_use", id: "t", name: "save_items", input: EXAMPLE_OUTPUT }],
};
const said = (text: string) => ({ stop_reason: "end_turn", content: [{ type: "text", text }] });

let ip = 0;
function request(fields: Record<string, string | File | File[]>, from = `10.0.0.${++ip}`) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ noticeDate: "2026-12-09", ...fields })) {
    for (const v of Array.isArray(value) ? value : [value]) form.append(key, v);
  }
  return new Request("http://localhost/api/analyze", {
    method: "POST",
    body: form,
    headers: { "x-forwarded-for": from },
  });
}

const image = (type = "image/png", size = 10) => new File([new Uint8Array(size)], "a", { type });

async function events(response: Response): Promise<AnalyzeEvent[]> {
  return (await response.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as AnalyzeEvent);
}

let logs: string[] = [];
beforeEach(() => {
  create.mockReset();
  create.mockResolvedValue(ok);
  vi.stubEnv("ANTHROPIC_MODEL", "claude-sonnet-5-5");
  logs = [];
  vi.spyOn(console, "info").mockImplementation((line: string) => void logs.push(line));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("정상 분석", () => {
  it("예시 A → 단계 순서대로, 7개 항목", async () => {
    const response = await POST(request({ text: EXAMPLE_NOTICE }));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");

    const all = await events(response);
    expect(all.map((e) => e.stage)).toEqual(["read", "extract", "verify", "done"]);
    const done = all[3] as Extract<AnalyzeEvent, { stage: "done" }>;
    expect(done.result.isNotice).toBe(true);
    expect(done.result.title).toBe("프로젝트 문서 제출 안내");
    expect(done.result.items.map((i) => i.type)).toEqual([
      "deadline", "todo", "todo", "todo", "todo", "risk", "dont",
    ]);
    expect(new Set(done.result.items.map((i) => i.id)).size).toBe(7);
    for (const item of done.result.items) {
      const { start, end, quote } = item.evidence!;
      expect(done.result.rawText.slice(start, end)).toBe(quote);
    }
  });

  it("multipart의 CRLF는 \\n으로 정리한다", async () => {
    const done = (await events(await POST(request({ text: EXAMPLE_NOTICE })))).at(-1) as Extract<
      AnalyzeEvent,
      { stage: "done" }
    >;
    expect(done.result.rawText).toBe(EXAMPLE_NOTICE);
  });

  it("공지가 아니면 isNotice false, 빈 목록", async () => {
    create.mockResolvedValue({
      ...ok,
      content: [{ ...ok.content[0], input: { is_notice: false, title: "", items: [] } }],
    });
    const all = await events(await POST(request({ text: "오늘 점심은 정말 맛있었다. 또 가고 싶다." })));
    expect(all.at(-1)).toMatchObject({ stage: "done", result: { isNotice: false, items: [] } });
  });

  it("이미지는 받아 적은 글자를 rawText로 쓴다", async () => {
    create.mockResolvedValueOnce(said(EXAMPLE_NOTICE)).mockResolvedValueOnce(ok);
    const all = await events(await POST(request({ images: [image()] })));
    expect(all.at(-1)).toMatchObject({ stage: "done", result: { rawText: EXAMPLE_NOTICE } });
  });

  it("PDF 쪽 이미지(source=pdf)는 5장까지 쪽별로 읽어 '---'로 잇는다 (D48)", async () => {
    create.mockImplementation(async (body: { system?: string }) =>
      body.system?.includes("받아 적는다") ? said(EXAMPLE_NOTICE) : ok,
    );
    const pages = [image("image/jpeg"), image("image/jpeg"), image("image/jpeg"), image("image/jpeg"), image("image/jpeg")];
    const all = await events(await POST(request({ source: "pdf", images: pages })));
    expect(all.at(-1)).toMatchObject({ stage: "done" });
    // 쪽마다 한 번씩 읽고(5) 항목 추출 한 번
    expect(create).toHaveBeenCalledTimes(6);
    const done = all.at(-1) as { result: { rawText: string } };
    expect(done.result.rawText.split("\n---\n")).toHaveLength(5);
  });

  it("로그에는 본문 없이 글자 수·시간·성공 여부만 남긴다", async () => {
    await events(await POST(request({ text: EXAMPLE_NOTICE })));
    expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0])).toEqual({
      event: "analyze",
      ok: true,
      via: "primary",
      chars: EXAMPLE_NOTICE.length,
      images: 0,
      ms: expect.any(Number),
    });
    expect(logs[0]).not.toContain("질문게시판");
  });
});

describe("입력 오류 (시작 전: 실제 상태 코드)", () => {
  it.each([
    ["19자", { text: "가".repeat(19) }, 400, "조금 더 긴 공지를 넣어 주세요"],
    ["공백뿐인 글", { text: " ".repeat(40) }, 400, "조금 더 긴 공지를 넣어 주세요"],
    ["5,001자", { text: "가".repeat(5001) }, 400, "5,000자까지 넣을 수 있어요"],
    ["둘 다 없음", {}, 400, "공지 글이나 이미지 중 하나만 보내 주세요"],
    ["둘 다 있음", { text: "가".repeat(30), images: [image()] }, 400, "공지 글이나 이미지 중 하나만 보내 주세요"],
    ["file 필드", { file: image("application/pdf") }, 400, "공지 글이나 이미지 중 하나만 보내 주세요"],
    ["이미지 4장", { images: [image(), image(), image(), image()] }, 400, "최대 3장까지 올릴 수 있어요"],
    ["HEIC", { images: [image("image/heic")] }, 400, "PNG, JPG, WEBP 파일만 올릴 수 있어요"],
    ["빈 이미지", { images: [image("image/png", 0)] }, 400, "PNG, JPG, WEBP 파일만 올릴 수 있어요"],
    ["날짜 형식", { text: "가".repeat(30), noticeDate: "12/9" }, 400, "공지 날짜를 확인해 주세요"],
    ["없는 날짜", { text: "가".repeat(30), noticeDate: "2026-02-30" }, 400, "공지 날짜를 확인해 주세요"],
  ])("%s", async (_, fields, status, message) => {
    const response = await POST(request(fields));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ code: "INVALID_INPUT", message });
    expect(create).not.toHaveBeenCalled();
  });

  it.each([20, 5000])("%i자는 통과한다", async (length) => {
    expect((await POST(request({ text: "가".repeat(length) }))).status).toBe(200);
  });

  it("source=pdf여도 6장은 400, 스캔 쪽수 안내", async () => {
    const pages = Array.from({ length: 6 }, () => image("image/jpeg"));
    const response = await POST(request({ source: "pdf", images: pages }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      code: "INVALID_INPUT",
      message: "스캔된 문서는 5쪽까지 읽을 수 있어요. 필요한 쪽만 저장해서 추가해 주세요",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("source=pdf 쪽 이미지는 합계 3.5MB까지, 넘으면 413", async () => {
    const half = Math.floor((3.5 * 1024 * 1024) / 2);
    const fits = await POST(request({ source: "pdf", images: [image("image/jpeg", half), image("image/jpeg", half)] }));
    expect(fits.status).toBe(200);
    await fits.text();
    const over = await POST(
      request({ source: "pdf", images: [image("image/jpeg", half), image("image/jpeg", half + 2)] }),
    );
    expect(over.status).toBe(413);
    expect(await over.json()).toMatchObject({ code: "TOO_LARGE" });
  });

  it.each([
    ["알 수 없는 source", { source: "docx", images: [image()] }],
    ["글과 함께 source=pdf", { source: "pdf", text: "가".repeat(30) }],
  ])("%s는 400", async (_, fields) => {
    const response = await POST(request(fields));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "INVALID_INPUT" });
  });

  it("10MB를 넘는 이미지는 413 TOO_LARGE", async () => {
    const response = await POST(request({ images: [image("image/png", 10 * 1024 * 1024 + 1)] }));
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ code: "TOO_LARGE" });
  });

  it("multipart가 아니면 400", async () => {
    const response = await POST(
      new Request("http://localhost/api/analyze", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(400);
  });

  it("같은 IP의 6번째 요청은 429와 남은 초", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await POST(request({ text: "짧음" }, "9.9.9.9"))).status).toBe(400);
    }
    const response = await POST(request({ text: EXAMPLE_NOTICE }, "9.9.9.9"));
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.code).toBe("RATE_LIMITED");
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(body.retryAfter).toBeLessThanOrEqual(60);
    expect(body.message).toBe(`${body.retryAfter}초 후 다시 시도해 주세요`);
    expect(response.headers.get("retry-after")).toBe(String(body.retryAfter));
  });
});

describe("분석 중 오류 (스트림 마지막 줄)", () => {
  const failed = {
    stage: "error",
    status: 502,
    code: "AI_FAILED",
    message: "AI가 잠시 응답하지 않아요. 다시 시도해 주세요",
  };
  const run = async () => events(await POST(request({ text: EXAMPLE_NOTICE })));

  it("첫 번째만 실패하면 대체 모델로 성공한다", async () => {
    create.mockRejectedValueOnce(new Error("boom"));
    expect((await run()).at(-1)?.stage).toBe("done");
    expect(create).toHaveBeenCalledTimes(2);
    expect(JSON.parse(logs[0])).toMatchObject({ ok: true, via: "fallback" });
  });

  it("모든 경로가 실패하면 502 AI_FAILED", async () => {
    create.mockRejectedValue(new Error("boom"));
    expect((await run()).at(-1)).toEqual(failed);
    expect(create).toHaveBeenCalledTimes(2); // 기본 모델 → 대체 모델
    expect(JSON.parse(logs[0])).toMatchObject({ ok: false, code: "AI_FAILED" });
  });

  it("save_items를 부르지 않으면 재요청 → 대체 모델 순으로 시도한다", async () => {
    create.mockResolvedValueOnce(said("네")).mockResolvedValueOnce(ok);
    expect((await run()).at(-1)?.stage).toBe("done");
    expect(JSON.parse(logs[0])).toMatchObject({ ok: true, via: "followup" });

    create.mockReset();
    create.mockResolvedValue(said("네"));
    expect((await run()).at(-1)).toEqual(failed);
    expect(create).toHaveBeenCalledTimes(3);
  });

  it("정상이면 로그 경로는 primary", async () => {
    await run();
    expect(JSON.parse(logs[0])).toMatchObject({ ok: true, via: "primary" });
  });

  it("45초를 넘기면 504 AI_TIMEOUT, 재시도하지 않는다", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    create.mockRejectedValue(new Error("aborted"));

    expect((await run()).at(-1)).toEqual({
      stage: "error",
      status: 504,
      code: "AI_TIMEOUT",
      message: "시간이 너무 오래 걸렸어요. 공지를 나눠서 추가해 보세요",
    });
    expect(timeout).toHaveBeenCalledWith(45_000);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("추출이 max_tokens에서 잘리면 TOO_MANY_ITEMS, 재시도하지 않는다", async () => {
    create.mockResolvedValue({ ...ok, stop_reason: "max_tokens" });
    expect((await run()).at(-1)).toEqual({
      stage: "error",
      status: 422,
      code: "TOO_MANY_ITEMS",
      message: "공지가 길어서 한 번에 정리하지 못했어요. 나눠서 추가해 보세요",
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("글자 읽기가 max_tokens에서 잘리면 TEXT_TOO_LONG, 재시도·추출하지 않는다", async () => {
    create.mockResolvedValue({ ...said("가".repeat(100)), stop_reason: "max_tokens" });
    const all = await events(await POST(request({ images: [image()] })));
    expect(all.map((e) => e.stage)).toEqual(["read", "error"]);
    expect(all[1]).toEqual({
      stage: "error",
      status: 422,
      code: "TEXT_TOO_LONG",
      message: "이미지에 글자가 너무 많아요. 나눠서 캡처해 추가해 보세요",
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("받아 적은 글자가 50자 미만이면 422 NO_TEXT_FOUND", async () => {
    create.mockResolvedValue(said("가".repeat(49)));
    const all = await events(await POST(request({ images: [image()] })));
    expect(all.map((e) => e.stage)).toEqual(["read", "error"]);
    expect(all[1]).toMatchObject({
      status: 422,
      code: "NO_TEXT_FOUND",
      message: "글자를 찾지 못했어요. 더 선명한 캡처를 올리거나 텍스트로 붙여 넣어 주세요",
    });
  });
});
