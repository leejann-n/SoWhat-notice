// GET /api/calendar/status — 설정 화면에 보일 연결·동기화 상태 (FR-30). 로그인한 본인의 행만(RLS)
import { parseReminders } from "@/lib/calendar/gcal";
import { missingGoogleConfig } from "@/lib/server/gcal/env";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await getServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return Response.json({ message: "로그인이 필요해요" }, { status: 401 });

  const found = await supabase
    .from("calendar_links")
    .select("google_calendar_id, google_refresh_token, sync_state, last_synced_at, last_synced_count, reminders")
    .eq("user_id", data.user.id)
    .maybeSingle();
  const row = found.data as {
    google_calendar_id: string | null;
    google_refresh_token: string | null; // 연결 여부만 보고, 값은 응답에 싣지 않는다
    sync_state: "idle" | "ok" | "error" | "reconnect";
    last_synced_at: string | null;
    last_synced_count: number;
    reminders: unknown;
  } | null;

  const missing = missingGoogleConfig();
  return Response.json({
    available: missing.length === 0,
    missing,
    // 해제해도 캘린더 id는 남기므로(재사용) 연결 여부는 토큰으로 본다
    connected: Boolean(row?.google_refresh_token),
    state: row?.sync_state ?? "idle",
    lastSyncedAt: row?.last_synced_at ?? null,
    count: row?.last_synced_count ?? 0,
    reminders: parseReminders(row?.reminders),
  });
}
