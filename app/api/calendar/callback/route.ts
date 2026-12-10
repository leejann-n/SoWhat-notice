// GET /api/calendar/callback — 구글이 돌려보내는 주소 (FR-30)
// state 서명·유효 시간·같은 브라우저 쿠키·현재 로그인 사용자가 모두 맞아야 토큰을 저장한다.
import { NextResponse, type NextRequest } from "next/server";
import { CALENDAR_NAME, DEFAULT_REMINDERS, ZONE } from "@/lib/calendar/gcal";
import { makeIcsToken } from "@/lib/calendar/token";
import { encryptToken, readState } from "@/lib/server/crypto";
import { googleCreds } from "@/lib/server/gcal/env";
import { CALENDAR_SCOPE, createCalendar, exchangeCode, findAppCalendar } from "@/lib/server/gcal/google";
import { getAdminClient } from "@/lib/server/supabaseAdmin";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const NONCE_COOKIE = "sw_gcal_nonce";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const done = (code: string) => {
    const response = NextResponse.redirect(new URL(`/settings?calendar=${code}`, origin));
    response.cookies.set(NONCE_COOKIE, "", { path: "/api/calendar", maxAge: 0 });
    return response;
  };

  const creds = googleCreds();
  if (!creds) return done("unavailable");
  if (searchParams.get("error")) return done(searchParams.get("error") === "access_denied" ? "denied" : "failed");

  const state = readState(searchParams.get("state"), Date.now());
  const cookieNonce = request.cookies.get(NONCE_COOKIE)?.value;
  const code = searchParams.get("code");
  if (!state || !code || !cookieNonce || cookieNonce !== state.nonce) return done("failed");

  const { data } = await (await getServerClient()).auth.getUser();
  if (!data.user || data.user.id !== state.userId) return done("failed");

  try {
    const tokens = await exchangeCode(code, `${origin}/api/calendar/callback`, creds);
    // 구글은 항목별로 허용을 끌 수 있다. 캘린더 권한이 빠졌으면 연결로 치지 않는다
    if (!tokens.refresh_token || !tokens.scope?.split(" ").includes(CALENDAR_SCOPE)) return done("denied");

    const admin = getAdminClient();
    const found = await admin.from("calendar_links").select("google_calendar_id, google_refresh_token").eq("user_id", state.userId).maybeSingle();
    if (found.error) throw found.error;
    const existing = found.data as { google_calendar_id: string | null; google_refresh_token: string | null } | null;
    // 전용 캘린더는 하나만 쓴다. 저장된 id → 구글에 이미 만든 같은 이름의 캘린더 → 새로 만들기 순서.
    // (저장된 캘린더가 구글에서 지워졌다면 첫 동기화가 새로 만든다)
    const calendarId =
      existing?.google_calendar_id ??
      (await findAppCalendar(CALENDAR_NAME, tokens.access_token)) ??
      (await createCalendar(CALENDAR_NAME, ZONE, tokens.access_token));
    const fields = {
      google_refresh_token: encryptToken(tokens.refresh_token),
      google_calendar_id: calendarId,
      sync_state: "idle",
      // 구독 링크만 만들어 둔 행은 알림이 비어 있다. 처음 연결할 때만 기본(30분 전)을 넣는다
      ...(existing?.google_refresh_token ? {} : { reminders: DEFAULT_REMINDERS }),
    };
    const saved = existing
      ? await admin.from("calendar_links").update(fields).eq("user_id", state.userId)
      : await admin.from("calendar_links").insert({ user_id: state.userId, ics_token: makeIcsToken(), reminders: DEFAULT_REMINDERS, ...fields });
    if (saved.error) throw saved.error;
    return done("connected");
  } catch {
    return done("failed");
  }
}
