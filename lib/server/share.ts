// 읽기 전용 공유 링크의 서버 쪽 (FR-32, D51)
// - 공유 화면은 로그인 없이 열리므로 서비스 키로 share_id 하나에 해당하는 공지만 읽는다(필요한 열만).
// - 공유 켜기·끄기는 로그인한 본인의 세션(RLS)으로만 한다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromItemRow, type ItemRow } from "@/lib/store/rows";
import { isExpired, isShareId, shareExpiry, toSharedNotice, type SharedNotice } from "@/lib/share/rules";

/** noticeId·ownerId는 서버만 쓴다(주인이 자기 링크를 열었는지 가려내는 데). 화면용 공지에는 담지 않는다 */
export type SharedLookup =
  | { status: "ok"; notice: SharedNotice; expiresAt: string; noticeId: string; ownerId: string }
  | { status: "gone" };

const NOTICE_COLUMNS = "id, user_id, title, raw_text, notice_date, source, created_at, share_expires_at";
// 완료 표시·캘린더 일정 id·내 메모는 읽어 오지 않는다(메모는 memo 안에 있어 toSharedNotice가 note를 뺀다)
const ITEM_COLUMNS =
  "notice_id, id, user_id, position, type, text, detail, due_date, due_time, due_raw, evidence, needs_review, review_reasons, origin, memo";

interface PublicNoticeRow {
  id: string;
  user_id: string;
  title: string;
  raw_text: string;
  notice_date: string;
  source: SharedNotice["source"];
  created_at: string;
  share_expires_at: string | null;
}

/** 없는 링크·만료·형식 오류는 모두 gone. DB 오류는 던진다(없는 링크로 착각하지 않게) */
export async function loadSharedNotice(admin: SupabaseClient, shareId: string, now: Date): Promise<SharedLookup> {
  if (!isShareId(shareId)) return { status: "gone" };
  const found = await admin.from("notices").select(NOTICE_COLUMNS).eq("share_id", shareId).limit(1);
  if (found.error) throw found.error;
  const row = ((found.data ?? []) as PublicNoticeRow[])[0];
  if (!row || isExpired(row.share_expires_at, now)) return { status: "gone" };

  const items = await admin
    .from("items")
    .select(ITEM_COLUMNS)
    .eq("notice_id", row.id)
    .eq("user_id", row.user_id)
    .order("position", { ascending: true });
  if (items.error) throw items.error;

  const notice = toSharedNotice({
    title: row.title,
    rawText: row.raw_text,
    noticeDate: row.notice_date,
    source: row.source,
    createdAt: new Date(row.created_at).toISOString(),
    items: ((items.data ?? []) as Omit<ItemRow, "done" | "gcal_event_id">[]).map((r) =>
      fromItemRow({ ...r, done: false, gcal_event_id: null }),
    ),
  });
  return {
    status: "ok",
    notice,
    expiresAt: new Date(row.share_expires_at as string).toISOString(),
    noticeId: row.id,
    ownerId: row.user_id,
  };
}

export interface ShareInfo {
  shareId: string;
  expiresAt: string;
}

/**
 * 공유를 켠다. 이미 유효한 링크가 있으면 그대로 돌려주고(같은 링크), 없거나 만료됐으면 새 id로 30일을 새로 준다.
 * 내 공지가 아니거나 아직 저장 전이면 null. client는 로그인한 사용자의 세션 클라이언트여야 한다(RLS)
 */
export async function createShare(
  client: SupabaseClient,
  noticeId: string,
  now: Date,
  makeId: () => string,
): Promise<ShareInfo | null> {
  const found = await client.from("notices").select("share_id, share_expires_at").eq("id", noticeId).maybeSingle();
  if (found.error) throw found.error;
  const row = found.data as { share_id: string | null; share_expires_at: string | null } | null;
  if (!row) return null;
  if (row.share_id && isShareId(row.share_id) && !isExpired(row.share_expires_at, now)) {
    return { shareId: row.share_id, expiresAt: new Date(row.share_expires_at as string).toISOString() };
  }
  const info = { shareId: makeId(), expiresAt: shareExpiry(now) };
  const saved = await client
    .from("notices")
    .update({ share_id: info.shareId, share_expires_at: info.expiresAt })
    .eq("id", noticeId)
    .select("id");
  if (saved.error) throw saved.error;
  if ((saved.data ?? []).length === 0) return null;
  // 정말 저장됐는지 다시 읽어 확인한다(성공처럼 보이는데 DB에 없는 경우를 막는다)
  const check = await client.from("notices").select("share_id, share_expires_at").eq("id", noticeId).maybeSingle();
  if (check.error) throw check.error;
  const stored = check.data as { share_id: string | null } | null;
  if (stored?.share_id !== info.shareId) throw new Error("share_id가 저장되지 않았어요");
  return info;
}

/** 공유를 끈다. 링크는 바로 열리지 않는다. 내 공지가 아니면 false */
export async function stopShare(client: SupabaseClient, noticeId: string): Promise<boolean> {
  const saved = await client
    .from("notices")
    .update({ share_id: null, share_expires_at: null })
    .eq("id", noticeId)
    .select("id");
  if (saved.error) throw saved.error;
  return (saved.data ?? []).length > 0;
}
