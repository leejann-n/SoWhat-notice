// 요청마다 로그인 세션(쿠키)을 갱신한다. Next.js 16에서 middleware는 proxy로 이름이 바뀌었다.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const hasAuthCookie = (request: NextRequest) => request.cookies.getAll().some((c) => c.name.startsWith("sb-"));

// 로그인 풀림 조사용 진단 로그. 토큰·쿠키 값은 절대 남기지 않고 이름·상태·오류 코드만 남긴다.
// 로그 줄 끝에 빌드(배포) id를 붙인다. 배포 직후에 풀리는지 가리려는 진단용이다(브라우저 진단 기록과 같은 값)
const tag = () => ` [빌드 ${process.env.NEXT_PUBLIC_BUILD_ID || "local"}]`;

const isRefreshCall = (input: RequestInfo | URL) => String(input instanceof Request ? input.url : input).includes("/auth/v1/token?grant_type=refresh_token");

async function loggedFetch(input: RequestInfo | URL, init?: RequestInit) {
  if (!isRefreshCall(input)) return fetch(input, init);
  console.info(`[auth] 갱신 시도${tag()}`);
  try {
    const res = await fetch(input, init);
    if (res.ok) console.info(`[auth] 갱신 성공${tag()}`);
    else {
      const body = (await res.clone().json().catch(() => null)) as { code?: unknown; error_code?: unknown } | null;
      const code = String(body?.code ?? body?.error_code ?? "-").slice(0, 60);
      console.warn(`[auth] 갱신 실패: ${code} (status ${res.status})${tag()}`);
    }
    return res;
  } catch (e) {
    console.warn(`[auth] 갱신 실패: 네트워크 오류 ${(e as Error).name}${tag()}`);
    throw e;
  }
}

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // 키가 없으면 게스트 모드로만 동작

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    global: { fetch: loggedFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        const removed = list.filter(({ name, value, options }) => name.startsWith("sb-") && (value === "" || options?.maxAge === 0)).map((c) => c.name);
        if (removed.length > 0) console.warn(`[auth] sb- 쿠키 삭제 응답: ${[...new Set(removed)].join(", ")} (${request.nextUrl.pathname})${tag()}`);
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        // 갱신된 쿠키가 담긴 응답은 캐시되면 안 된다(라이브러리가 주는 no-store 헤더를 그대로 붙인다)
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // 토큰이 만료됐으면 여기서 새로 받아 쿠키에 쓴다
  const { data, error } = await supabase.auth.getClaims();
  // 로그인 쿠키가 있는데 갱신에 실패하면(예: 갱신 토큰 재사용·만료) 로그아웃처럼 보인다. 원인 코드만 남긴다(토큰은 남기지 않는다)
  if (error && hasAuthCookie(request)) {
    const code = (error as { code?: string }).code ?? error.name;
    console.warn(`[auth] 세션 갱신 실패: ${code} (status ${(error as { status?: number }).status ?? "-"})${tag()}`);
  }
  // 오류도 사용자도 없는데 쿠키가 있다: 라이브러리가 쿠키 속 세션을 못 쓰고 버린 경우(모양 불량·조각 문제 등)
  if (!error && !data && hasAuthCookie(request)) console.warn(`[auth] 세션 없음: 로그인 쿠키는 있지만 읽을 수 있는 세션이 없어요 (${request.nextUrl.pathname})${tag()}`);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
