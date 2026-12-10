import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadStore, rangeExpectation } from "./run";

const evalDir = join(process.cwd(), "eval");

describe("loadStore", () => {
  it("텍스트 공지 15건의 정답 항목을 {공지}-{순서} id로 만든다", () => {
    const { items, notices } = loadStore(evalDir);
    expect(notices).toHaveLength(15);
    expect(items.find((i) => i.id === "01-0")).toMatchObject({ type: "deadline", due: { date: "2026-12-15", time: "14:00" } });
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });
});

describe("rangeExpectation", () => {
  it("이번 주(12/7~12/13)에는 마감이 없다", () => {
    const { items } = loadStore(evalDir);
    const e = rangeExpectation("thisWeek", items, new Date("2026-12-10T03:00:00Z"));
    expect(e.must).toEqual([]);
  });
  it("12/20까지는 오늘 이후 마감·할 일이 꼭 들어간다", () => {
    const { items } = loadStore(evalDir);
    const e = rangeExpectation("untilDec20", items, new Date("2026-12-10T03:00:00Z"));
    expect(e.must).toContain("01-1");
    expect(e.must).not.toContain("12-3"); // 12/26
  });
});

describe("rangeExpectation 참고 카드", () => {
  it("이번 주에 항목이 없으면 다음 가장 가까운 마감이 참고 후보다", () => {
    const { items } = loadStore(evalDir);
    const e = rangeExpectation("thisWeek", items, new Date("2026-12-10T03:00:00Z"));
    expect(e.reference).toBe("01-1"); // 12/14 22:00 발표 자료 (12/13까지 마감 없음)
  });
});
