import { describe, expect, it } from "vitest";
import { classify } from "./classify";

const due = { date: "2026-12-10", raw: "내일" };

describe("classify (FR-08)", () => {
  it("일시 있는 todo → deadline은 표시 없이 조용히 고친다", () => {
    expect(classify("todo", due)).toEqual({ type: "deadline", due, corrected: false });
  });

  it("일시 없는 deadline → todo + 보정 표시", () => {
    expect(classify("deadline", undefined)).toEqual({ type: "todo", due: undefined, corrected: true });
  });

  it.each(["risk", "dont"] as const)("%s의 일시는 버린다(유형 보정은 아님)", (type) => {
    expect(classify(type, due)).toEqual({ type, due: undefined, corrected: false });
  });

  it("맞는 분류는 그대로", () => {
    expect(classify("deadline", due)).toEqual({ type: "deadline", due, corrected: false });
    expect(classify("todo", undefined)).toEqual({ type: "todo", due: undefined, corrected: false });
  });
});
