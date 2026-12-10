// 요청마다 로그인 세션(쿠키)을 갱신한다. Next.js 16에서 middleware는 proxy로 이름이 바뀌었다.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const hasAuthCookie = (request: NextRequest) => request.cookies.getAll().some((c) => c.name.startsWith("sb-"));

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // 키가 없으면 게스트 모드로만 동작

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        // 갱신된 쿠키가 담긴 응답은 캐시되면 안 된다(라이브러리가 주는 no-store 헤더를 그대로 붙인다)
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // 토큰이 만료됐으면 여기서 새로 받아 쿠키에 쓴다
  const { error } = await supabase.auth.getClaims();
  // 로그인 쿠키가 있는데 갱신에 실패하면(예: 갱신 토큰 재사용·만료) 로그아웃처럼 보인다. 원인 코드만 남긴다(토큰은 남기지 않는다)
  if (error && hasAuthCookie(request)) {
    const code = (error as { code?: string }).code ?? error.name;
    console.warn(`[auth] 세션 갱신 실패: ${code} (status ${(error as { status?: number }).status ?? "-"})`);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
