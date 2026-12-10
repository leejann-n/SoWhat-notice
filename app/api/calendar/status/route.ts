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
    .select("google_calendar_id, sync_state, last_synced_at, last_synced_count, reminders")
    .eq("user_id", data.user.id)
    .maybeSingle();
  const row = found.data as {
    google_calendar_id: string | null;
    sync_state: "idle" | "ok" | "error" | "reconnect";
    last_synced_at: string | null;
    last_synced_count: number;
    reminders: unknown;
  } | null;

  const missing = missingGoogleConfig();
  return Response.json({
    available: missing.length === 0,
    missing,
    connected: Boolean(row?.google_calendar_id),
    state: row?.sync_state ?? "idle",
    lastSyncedAt: row?.last_synced_at ?? null,
    count: row?.last_synced_count ?? 0,
    reminders: parseReminders(row?.reminders),
  });
}
