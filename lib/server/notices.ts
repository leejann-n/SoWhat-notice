// 서비스 키로 한 사용자의 공지·항목을 읽어 캘린더용으로 묶는다 (구독 피드·구글 동기화가 함께 쓴다)
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarNotice } from "@/lib/calendar/event";
import { fromItemRow, type ItemRow } from "@/lib/store/rows";

/** user_id로 거른 결과만 돌려준다. 호출하는 쪽이 userId를 세션이나 토큰으로 확정해야 한다 */
export async function loadNotices(admin: SupabaseClient, userId: string): Promise<CalendarNotice[]> {
  const [notices, items] = await Promise.all([
    admin.from("notices").select("id, title").eq("user_id", userId),
    admin.from("items").select("*").eq("user_id", userId).order("position", { ascending: true }),
  ]);
  if (notices.error) throw notices.error;
  if (items.error) throw items.error;

  const byNotice = new Map<string, ItemRow[]>();
  for (const row of (items.data ?? []) as ItemRow[]) {
    byNotice.set(row.notice_id, [...(byNotice.get(row.notice_id) ?? []), row]);
  }
  return ((notices.data ?? []) as { id: string; title: string }[]).map((n) => ({
    id: n.id,
    title: n.title,
    items: (byNotice.get(n.id) ?? []).map(fromItemRow),
  }));
}
