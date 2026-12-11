// 처음 온 사람용 소개 화면(/welcome)을 언제 보여 줄지 정하는 순수 함수 (D52).
// 인증·세션 코드는 건드리지 않는다: 로그인 쿠키 이름을 @supabase/ssr의 기본 규칙(sb-<ref>-auth-token)대로 계산해 읽기만 한다.

/** 소개를 이미 거쳤거나 쓰던 사람이라는 표시 쿠키 */
export const WELCOME_COOKIE = "sw_seen";

/** Supabase 주소의 첫 마디(ref)로 로그인 쿠키 이름을 만든다. 긴 세션은 `.0`부터 조각으로 나뉘어 저장된다 */
export function supabaseAuthCookieNames(supabaseUrl: string | undefined): string[] {
  if (!supabaseUrl) return [];
  let ref: string;
  try {
    ref = new URL(supabaseUrl).hostname.split(".")[0];
  } catch {
    return [];
  }
  if (!ref) return [];
  const base = `sb-${ref}-auth-token`;
  return [base, `${base}.0`];
}

export interface WelcomeRedirect {
  source: string;
  destination: string;
  permanent: false;
  has?: undefined;
  missing: { type: "cookie"; key: string }[];
}

/** next.config의 redirects. missing 조건은 모두 만족할 때만 이동한다 = 표시 쿠키도 로그인 쿠키도 없는 첫 방문 */
export function welcomeRedirects(supabaseUrl: string | undefined): WelcomeRedirect[] {
  return [
    {
      source: "/",
      destination: "/welcome",
      permanent: false,
      missing: [WELCOME_COOKIE, ...supabaseAuthCookieNames(supabaseUrl)].map((key) => ({ type: "cookie" as const, key })),
    },
  ];
}

/** document.cookie 문자열에 로그인 쿠키(전체 또는 조각)가 있는가 */
export function hasLoginCookie(cookieHeader: string, names: readonly string[]): boolean {
  if (names.length === 0) return false;
  const present = new Set(cookieHeader.split(";").map((part) => part.trim().split("=")[0]));
  return names.some((name) => present.has(name));
}
