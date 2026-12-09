// FR-11 '확인 필요' 판정
export interface ReviewChecks {
  lowConfidence: boolean;
  noEvidence: boolean;
  invalidDate: boolean;
  truncated: boolean;
  typeCorrected: boolean;
}

export type ReviewReason = keyof ReviewChecks;

export function getReviewReasons(checks: ReviewChecks): ReviewReason[] {
  return (Object.keys(checks) as ReviewReason[]).filter((key) => checks[key]);
}

export function needsReview(checks: ReviewChecks): boolean {
  return getReviewReasons(checks).length > 0;
}

export function truncate(text: string, max: number): { value: string; truncated: boolean } {
  const chars = [...text];
  if (chars.length <= max) return { value: text, truncated: false };
  return { value: chars.slice(0, max).join(""), truncated: true };
}
