// 소개 화면(/welcome)을 건너뛸지 정한다 (D52). 인증·세션 코드는 건드리지 않고 로그인 쿠키 이름만 읽는다.
import { WELCOME_COOKIE, hasLoginCookie, supabaseAuthCookieNames } from "@/lib/core/welcome";
import { getLocalRepository } from "@/lib/store";

const FOUR_HUNDRED_DAYS = 400 * 24 * 60 * 60;

/** 소개를 거쳤거나 쓰던 사람이라고 표시한다. 홈(`/`)의 리다이렉트가 이 쿠키를 본다 */
export function markWelcomeSeen(): void {
  try {
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${WELCOME_COOKIE}=1; path=/; max-age=${FOUR_HUNDRED_DAYS}; samesite=lax${secure}`;
  } catch {
    // 쿠키를 못 심어도 동작에는 지장이 없다(다음에 소개가 한 번 더 보일 뿐)
  }
}

/** 로그인했거나 이 브라우저에 저장된 공지가 있으면 소개를 건너뛴다 */
export async function shouldSkipWelcome(): Promise<boolean> {
  if (hasLoginCookie(document.cookie, supabaseAuthCookieNames(process.env.NEXT_PUBLIC_SUPABASE_URL))) return true;
  try {
    const { notices } = await getLocalRepository().list();
    return notices.length > 0;
  } catch {
    return false;
  }
}
