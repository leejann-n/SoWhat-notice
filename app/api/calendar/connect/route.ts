// GET /api/calendar/connect — 구글 캘린더 연결 시작 (FR-30)
// 로그인한 사용자만. 구글 화면으로 보내기 전에 사용자와 브라우저를 묶는 state·쿠키를 만든다.
import { NextResponse, type NextRequest } from "next/server";
import { makeState, newNonce } from "@/lib/server/crypto";
import { googleCreds } from "@/lib/server/gcal/env";
import { authUrl } from "@/lib/server/gcal/google";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const NONCE_COOKIE = "sw_gcal_nonce";

export async function GET(request: NextRequest) {
  const { origin } = request.nextUrl;
  const back = (code: string) => NextResponse.redirect(new URL(`/settings?calendar=${code}`, origin));

  const creds = googleCreds();
  if (!creds) return back("unavailable");
  const { data } = await (await getServerClient()).auth.getUser();
  if (!data.user) return back("login");

  const nonce = newNonce();
  const response = NextResponse.redirect(
    authUrl({
      clientId: creds.clientId,
      redirectUri: `${origin}/api/calendar/callback`,
      state: makeState(data.user.id, nonce, Date.now()),
      loginHint: data.user.email ?? undefined,
    }),
  );
  response.cookies.set(NONCE_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/api/calendar",
    maxAge: 600,
  });
  return response;
}
