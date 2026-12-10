// 로그인 돌아오기 주소(/auth/callback) 처리에 쓰는 순수 함수 (FR-25)

export type AuthFailure = "expired" | "cancelled" | "failed";

/** 같은 사이트 안의 경로만 허용한다. 그 밖에는 홈으로 */
export function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/";
  return next;
}

export function classifyAuthError(params: {
  error?: string | null;
  error_code?: string | null;
  error_description?: string | null;
}): AuthFailure | null {
  if (!params.error && !params.error_code) return null;
  if (params.error_code === "otp_expired") return "expired";
  if (params.error === "access_denied") return "cancelled";
  return "failed";
}
