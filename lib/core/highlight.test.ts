import { describe, expect, it } from "vitest";
import { buildSegments } from "./highlight";

const ev = (start: number, end: number) => ({ quote: "", start, end });
const TEXT = "0123456789ABCDEFGHIJ"; // 20자

describe("buildSegments", () => {
  it("근거가 없으면 원문 전체가 한 구간(칠하지 않음)", () => {
    expect(buildSegments(TEXT, [{ id: "a", evidence: null }])).toEqual([
      { start: 0, end: 20, ids: [], colorId: null },
    ]);
  });

  it("근거 구간을 앞뒤 일반 구간과 함께 나눈다", () => {
    const segments = buildSegments(TEXT, [{ id: "a", evidence: ev(5, 10) }]);
    expect(segments).toEqual([
      { start: 0, end: 5, ids: [], colorId: null },
      { start: 5, end: 10, ids: ["a"], colorId: "a" },
      { start: 10, end: 20, ids: [], colorId: null },
    ]);
  });

  it("겹치면 먼저 시작하는 항목 색으로 칠하고 겹친 항목을 모두 담는다", () => {
    const segments = buildSegments(TEXT, [
      { id: "late", evidence: ev(8, 14) },
      { id: "early", evidence: ev(4, 10) },
    ]);
    expect(segments).toEqual([
      { start: 0, end: 4, ids: [], colorId: null },
      { start: 4, end: 8, ids: ["early"], colorId: "early" },
      { start: 8, end: 10, ids: ["late", "early"], colorId: "early" },
      { start: 10, end: 14, ids: ["late"], colorId: "late" },
      { start: 14, end: 20, ids: [], colorId: null },
    ]);
  });

  it("시작이 같으면 목록에서 앞선 항목 색", () => {
    const segments = buildSegments(TEXT, [
      { id: "a", evidence: ev(2, 6) },
      { id: "b", evidence: ev(2, 4) },
    ]);
    expect(segments[1]).toEqual({ start: 2, end: 4, ids: ["a", "b"], colorId: "a" });
  });

  it("범위를 벗어나거나 비어 있는 근거는 무시하고, 끝은 원문 길이로 맞춘다", () => {
    const segments = buildSegments(TEXT, [
      { id: "bad", evidence: ev(5, 5) },
      { id: "neg", evidence: ev(-3, 2) },
      { id: "over", evidence: ev(18, 99) },
    ]);
    expect(segments.map((s) => [s.start, s.end, s.colorId])).toEqual([
      [0, 2, "neg"],
      [2, 18, null],
      [18, 20, "over"],
    ]);
  });

  it("구간을 이어 붙이면 원문과 같다", () => {
    const segments = buildSegments(TEXT, [{ id: "a", evidence: ev(3, 9) }]);
    expect(segments.map((s) => TEXT.slice(s.start, s.end)).join("")).toBe(TEXT);
  });

  it("빈 원문은 구간이 없다", () => {
    expect(buildSegments("", [])).toEqual([]);
  });
});
