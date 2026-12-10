// 로그인 화면에서 쓰는 순수 함수와 문구 (FR-25, 7.8)
import { safeNextPath } from "@/lib/supabase/callback";

export const LOGIN_COPY = {
  title: "어디서든 이어서 보려면",
  description: "로그인하면 휴대폰과 PC에서 같은 목록을 보고, 마감을 내 캘린더에 자동으로 넣어 드려요",
  google: "구글로 계속하기",
  email: "이메일로 계속하기",
  guest: "로그인 없이 둘러보기",
} as const;

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** 구글·매직 링크에서 돌아올 주소. 로그인 전에 보던 화면(next)으로 돌아온다 */
export function callbackUrl(origin: string, next: string): string {
  return `${origin}/auth/callback?next=${encodeURIComponent(safeNextPath(next))}`;
}

/** /auth/callback이 붙여 준 ?login= 값을 사용자 문구로 바꾼다. 알 수 없으면 null */
export function loginResultMessage(value: string | null): string | null {
  switch (value) {
    case "expired":
      return "링크가 만료됐어요. 다시 보내 드릴까요?";
    case "cancelled":
      return "로그인을 취소했어요. 저장한 공지는 그대로예요";
    case "failed":
      return "로그인하지 못했어요. 잠시 후 다시 시도해 주세요";
    default:
      return null;
  }
}

export function initialOf(user: { name?: string | null; email?: string | null }): string {
  const name = user.name?.trim();
  if (name) return [...name][0];
  const email = user.email?.trim();
  return email ? [...email][0].toUpperCase() : "?";
}
