// FR-11 '확인 필요' 판정
import type { ReviewReason } from "./types";

export interface ReviewChecks {
  lowConfidence: boolean;
  noEvidence: boolean;
  invalidDate: boolean;
  truncated: boolean;
  typeCorrected: boolean;
}

/** 배지를 눌렀을 때 보여 줄 문구 */
export const REVIEW_MESSAGES: Record<ReviewReason, string> = {
  low_confidence: "쭉이가 확실하지 않대요",
  evidence_not_found: "원문에서 근거를 찾지 못했어요",
  date_invalid: "날짜를 확인해 주세요",
  truncated: "글이 길어서 일부를 줄였어요",
  type_corrected: "마감 일시가 없어 할 일로 바꿨어요",
};

const REASONS: Record<keyof ReviewChecks, ReviewReason> = {
  lowConfidence: "low_confidence",
  noEvidence: "evidence_not_found",
  invalidDate: "date_invalid",
  truncated: "truncated",
  typeCorrected: "type_corrected",
};

export function getReviewReasons(checks: ReviewChecks): ReviewReason[] {
  return (Object.keys(REASONS) as (keyof ReviewChecks)[])
    .filter((key) => checks[key])
    .map((key) => REASONS[key]);
}

export function truncate(text: string, max: number): { value: string; truncated: boolean } {
  const chars = [...text];
  if (chars.length <= max) return { value: text, truncated: false };
  return { value: chars.slice(0, max).join(""), truncated: true };
}
