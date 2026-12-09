import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeResult } from "@/lib/ai/protocol";
import { loadPending, savePending } from "./pending";

const result: AnalyzeResult = { rawText: "원문", title: "제목", items: [], isNotice: true };

beforeEach(() => sessionStorage.clear());

describe("임시 결과", () => {
  it("저장하면 id를 주고, 같은 id로 다시 읽는다", () => {
    const id = savePending({ result, noticeDate: "2026-12-09", source: "text" });
    expect(id).toMatch(/^[\w-]{10}$/);
    expect(loadPending(id)).toEqual({ result, noticeDate: "2026-12-09", source: "text" });
  });

  it("새로고침해도 남는다 (메모리를 비워도 sessionStorage에서 읽음)", async () => {
    const id = savePending({ result, noticeDate: "2026-12-09", source: "image" });
    vi.resetModules();
    const fresh = await import("./pending");
    expect(fresh.loadPending(id)?.source).toBe("image");
  });

  it("없는 id와 깨진 데이터는 null", () => {
    expect(loadPending("nope")).toBeNull();
    sessionStorage.setItem("sowhat:pending:bad", "{깨짐");
    expect(loadPending("bad")).toBeNull();
    sessionStorage.setItem("sowhat:pending:odd", JSON.stringify({ result: 1 }));
    expect(loadPending("odd")).toBeNull();
  });
});
