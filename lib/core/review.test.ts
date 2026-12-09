import { describe, expect, it } from "vitest";
import { getReviewReasons, REVIEW_MESSAGES, truncate } from "./review";

const ok = {
  lowConfidence: false,
  noEvidence: false,
  invalidDate: false,
  ambiguousDate: false,
  truncated: false,
  typeCorrected: false,
};

describe("getReviewReasons (FR-11)", () => {
  it("문제가 없으면 빈 목록", () => {
    expect(getReviewReasons(ok)).toEqual([]);
  });

  it.each([
    ["lowConfidence", "low_confidence"],
    ["noEvidence", "evidence_not_found"],
    ["invalidDate", "date_invalid"],
    ["ambiguousDate", "date_ambiguous"],
    ["truncated", "truncated"],
    ["typeCorrected", "type_corrected"],
  ])("%s → %s", (check, reason) => {
    expect(getReviewReasons({ ...ok, [check]: true })).toEqual([reason]);
  });

  it("정해진 문구", () => {
    expect(REVIEW_MESSAGES.low_confidence).toBe("쭉이도 확실하지 않아요. 한 번 확인해 주세요");
    expect(REVIEW_MESSAGES.date_ambiguous).toBe("요일만 있어서 날짜를 짐작했어요. 맞는지 확인해 주세요");
  });

  it("모든 이유에 해요체 문구가 있다", () => {
    const all = getReviewReasons({
      lowConfidence: true,
      noEvidence: true,
      invalidDate: true,
      ambiguousDate: true,
      truncated: true,
      typeCorrected: true,
    });
    expect(Object.keys(REVIEW_MESSAGES)).toEqual(all);
    expect(REVIEW_MESSAGES.evidence_not_found).toBe("원문에서 근거를 찾지 못했어요");
    expect(REVIEW_MESSAGES.date_invalid).toBe("날짜를 확인해 주세요");
    for (const message of Object.values(REVIEW_MESSAGES)) expect(message).toMatch(/요$/);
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
