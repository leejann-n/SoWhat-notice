// 로그인 풀림 진단 기록 (브라우저 쪽). 로그인이 왜 풀렸는지 배포 사이트에서 잡으려고 남긴다.
// 남기는 것: 시각·이벤트 이름·세션 유무·sb- 쿠키 수·빌드 id·(사용자가 누르지 않은 로그아웃이면) 직전 갱신 요청의 상태와 오류 코드.
// 토큰·이메일·사용자 id는 받지도 저장하지도 않는다(항목은 lib/core/authDiag의 허용 목록으로만 만든다).
// 이 기록은 어떤 경우에도 앱 동작을 막지 않는다: 모든 저장·읽기는 실패해도 조용히 넘어간다.
// 저장 키는 "sowhat:" 로 시작하지 않는다(게스트 데이터 비우기 clearAll이 지우지 못하게).
import {
  appendEntry,
  buildAuthEntry,
  countSbCookies,
  formatEntry,
  isCookieLoss,
  parseEntries,
  safeCode,
  type DiagEntry,
  type PrevVisit,
} from "@/lib/core/authDiag";

export const LOG_KEY = "sw-auth-diag:log";
export const LAST_KEY = "sw-auth-diag:last";
const SIGNOUT_KEY = "sw-auth-diag:signout";
const SIGNOUT_WINDOW_MS = 15_000;

const buildId = () => process.env.NEXT_PUBLIC_BUILD_ID || "local";

let lastRefresh: { at: number; status: number | null; code: string } | null = null;
export const clearLastRefresh = () => {
  lastRefresh = null;
};

export function readDiag(): DiagEntry[] {
  try {
    return parseEntries(localStorage.getItem(LOG_KEY));
  } catch {
    return [];
  }
}

export function diagText(): string {
  return readDiag().map(formatEntry).join("\n");
}

function writeLog(entries: DiagEntry[]) {
  localStorage.setItem(LOG_KEY, JSON.stringify(entries));
}

function readLast(): PrevVisit | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PrevVisit>;
    if (typeof value.cookies !== "number" || typeof value.at !== "string" || typeof value.build !== "string") return null;
    return { cookies: value.cookies, at: value.at, build: value.build };
  } catch {
    return null;
  }
}

function remember(cookies: number, now: Date) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ cookies, at: now.toISOString(), build: buildId() }));
  } catch {
    // 기억하지 못해도 동작에는 지장이 없다
  }
}

/** [로그아웃]·탈퇴로 세션을 끊기 직전에 부른다. 다른 탭에도 보이도록 localStorage에 둔다 */
export function markUserSignOut(source: "button" | "delete"): void {
  try {
    localStorage.setItem(SIGNOUT_KEY, JSON.stringify({ at: Date.now(), source }));
  } catch {
    // 표시를 못 남기면 사용자가 누르지 않은 것으로 기록될 뿐이다
  }
}

function userSignOutRecent(now: Date): boolean {
  try {
    const value = JSON.parse(localStorage.getItem(SIGNOUT_KEY) ?? "null") as { at?: unknown } | null;
    return typeof value?.at === "number" && now.getTime() - value.at >= 0 && now.getTime() - value.at <= SIGNOUT_WINDOW_MS;
  } catch {
    return false;
  }
}

/** onAuthStateChange의 모든 이벤트를 남긴다. session·user는 받지 않고 세션 유무만 받는다 */
export function recordAuthEvent(event: string, hasSession: boolean): void {
  try {
    const now = new Date();
    const cookies = countSbCookies(document.cookie);
    const entry = buildAuthEntry(
      {
        event,
        hasSession,
        cookies,
        build: buildId(),
        ...(event === "SIGNED_OUT"
          ? {
              userInitiated: userSignOutRecent(now),
              refresh: lastRefresh
                ? { status: lastRefresh.status, code: lastRefresh.code, secondsBefore: Math.max(0, Math.round((now.getTime() - lastRefresh.at) / 1000)) }
                : undefined,
            }
          : {}),
      },
      now,
    );
    writeLog(appendEntry(readDiag(), entry));
    remember(cookies, now);
  } catch {
    // 기록 실패는 무시한다
  }
}

const isRefreshCall = (input: RequestInfo | URL) =>
  String(input instanceof Request ? input.url : input).includes("/auth/v1/token?grant_type=refresh_token");

/** 브라우저 Supabase 클라이언트의 fetch. 갱신 요청의 결과(상태·오류 코드)만 기억하고 응답은 그대로 돌려준다 */
export async function diagFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!isRefreshCall(input)) return fetch(input, init);
  try {
    const response = await fetch(input, init);
    let code = "ok";
    if (!response.ok) {
      const body = (await response.clone().json().catch(() => null)) as { code?: unknown; error_code?: unknown } | null;
      code = safeCode(body?.code ?? body?.error_code);
    }
    lastRefresh = { at: Date.now(), status: response.status, code };
    return response;
  } catch (error) {
    lastRefresh = { at: Date.now(), status: null, code: "network_error" };
    throw error;
  }
}

/**
 * 페이지를 열 때 한 번 부른다. "직전 방문에는 로그인 쿠키가 있었는데 지금은 0개"면 그 사실을 남기고,
 * 페이지를 숨길 때마다 지금의 쿠키 수를 기억한다. 돌려주는 함수로 정리한다.
 */
export function startAuthDiagnostics(): () => void {
  try {
    const now = new Date();
    const cookies = countSbCookies(document.cookie);
    const prev = readLast();
    if (isCookieLoss(prev, cookies)) {
      writeLog(appendEntry(readDiag(), buildAuthEntry({ kind: "page_load_cookies_lost", cookies, build: buildId(), prev: prev ?? undefined }, now)));
    }
    remember(cookies, now);
  } catch {
    // 기록 실패는 무시한다
  }
  const onHide = () => {
    if (document.visibilityState === "hidden") remember(countSbCookies(document.cookie), new Date());
  };
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", onHide);
  return () => {
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", onHide);
  };
}
