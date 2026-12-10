// 캘린더 연결 행(calendar_links)의 구독 토큰 읽기·만들기·다시 만들기 (FR-31)
// 로그인한 본인의 세션(RLS)으로만 부른다. 서비스 키는 쓰지 않는다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { makeIcsToken } from "@/lib/calendar/token";

const TABLE = "calendar_links";

async function readToken(client: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await client.from(TABLE).select("ics_token").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return (data as { ics_token: string } | null)?.ics_token ?? null;
}

/** 있으면 그대로, 없으면 새로 만든다. 동시에 두 번 불려도 하나로 모인다 */
export async function getOrCreateIcsToken(client: SupabaseClient, userId: string): Promise<string> {
  const existing = await readToken(client, userId);
  if (existing) return existing;
  const { error } = await client.from(TABLE).insert({ user_id: userId, ics_token: makeIcsToken() });
  if (error) {
    const raced = await readToken(client, userId); // 다른 탭이 먼저 만들었을 수 있다
    if (raced) return raced;
    throw error;
  }
  const created = await readToken(client, userId);
  if (!created) throw new Error("구독 주소를 만들지 못했어요");
  return created;
}

/** 새 토큰으로 바꾼다. 이전 주소는 바로 404가 된다 */
export async function regenerateIcsToken(client: SupabaseClient, userId: string): Promise<string> {
  const token = makeIcsToken();
  const { data, error } = await client.from(TABLE).update({ ics_token: token }).eq("user_id", userId).select("user_id");
  if (error) throw error;
  if (!data || data.length === 0) {
    const { error: insertError } = await client.from(TABLE).insert({ user_id: userId, ics_token: token });
    if (insertError) throw insertError;
  }
  return token;
}
