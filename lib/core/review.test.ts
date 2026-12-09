import { describe, expect, it } from "vitest";
import { getReviewReasons, needsReview, truncate } from "./review";

const ok = { lowConfidence: false, noEvidence: false, invalidDate: false, truncated: false, typeCorrected: false };

describe("needsReview (FR-11)", () => {
  it("문제가 없으면 false", () => {
    expect(needsReview(ok)).toBe(false);
    expect(getReviewReasons(ok)).toEqual([]);
  });

  it.each(Object.keys(ok))("%s 하나만 있어도 true", (key) => {
    const checks = { ...ok, [key]: true };
    expect(needsReview(checks)).toBe(true);
    expect(getReviewReasons(checks)).toEqual([key]);
  });
});

describe("truncate", () => {
  it.each([60, 100])("%i자까지는 그대로, 넘으면 자른다", (max) => {
    expect(truncate("가".repeat(max), max)).toEqual({ value: "가".repeat(max), truncated: false });
    expect(truncate("가".repeat(max + 1), max)).toEqual({ value: "가".repeat(max), truncated: true });
  });

  it("이모지를 반으로 자르지 않는다", () => {
    expect(truncate("😀😀", 1)).toEqual({ value: "😀", truncated: true });
  });
});
