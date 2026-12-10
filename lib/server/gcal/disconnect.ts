// 연결 해제: 구글 쪽 권한을 끊고, 원하면 전용 캘린더도 지운 뒤, 저장한 토큰을 비운다 (FR-30). 서버 전용.
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptToken } from "@/lib/server/crypto";
import { deleteCalendar, refreshAccessToken, revokeToken, type Fetch } from "./google";

export async function disconnectUser(
  userId: string,
  options: { deleteCalendar: boolean },
  deps: { admin: SupabaseClient; clientId: string; clientSecret: string; fetcher?: Fetch },
): Promise<{ calendarDeleted: boolean }> {
  const { admin, fetcher } = deps;
  const found = await admin
    .from("calendar_links")
    .select("google_refresh_token, google_calendar_id")
    .eq("user_id", userId)
    .maybeSingle();
  const link = found.data as { google_refresh_token: string | null; google_calendar_id: string | null } | null;
  let calendarDeleted = false;

  if (link?.google_refresh_token) {
    let refresh: string | null = null;
    try {
      refresh = decryptToken(link.google_refresh_token);
    } catch {
      // 키가 바뀌어 풀 수 없다. 저장한 값만 비운다
    }
    if (refresh) {
      if (options.deleteCalendar && link.google_calendar_id) {
        try {
          const accessToken = await refreshAccessToken(refresh, { clientId: deps.clientId, clientSecret: deps.clientSecret }, fetcher);
          await deleteCalendar(link.google_calendar_id, accessToken, fetcher);
          calendarDeleted = true;
        } catch {
          // 이미 권한이 없거나 구글 오류. 연결 해제는 계속한다
        }
      }
      await revokeToken(refresh, fetcher);
    }
  }

  // 캘린더가 구글에 남아 있으면 id를 기억해 둔다. 다시 연결할 때 새 캘린더를 또 만들지 않고 같은 것을 쓴다
  await admin
    .from("calendar_links")
    .update({
      google_refresh_token: null,
      ...(calendarDeleted ? { google_calendar_id: null } : {}),
      sync_state: "idle",
      last_synced_at: null,
      last_synced_count: 0,
    })
    .eq("user_id", userId);
  return { calendarDeleted };
}
