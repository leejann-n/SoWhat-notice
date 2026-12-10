// NoticeDb의 실제 구현: Supabase(Postgres)에 요청한다. RLS가 본인 행만 보이게 하고,
// 여기서도 user_id를 항상 채운다 (D43: items에도 user_id).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NoticeDb } from "./db";
import { StoreError } from "./repository";
import {
  fromRows,
  toItemColumns,
  toItemRow,
  toNoticeColumns,
  toNoticeRow,
  type ItemRow,
  type NoticeRow,
} from "./rows";

type NoticeWithItems = NoticeRow & { items: ItemRow[] };

function check<T>(result: { data: T; error: { message: string; code?: string } | null }): T {
  // 23505: unique 위반. 다시 시도해도 같으므로 안내 오류로 바로 알린다 (D46)
  if (result.error?.code === "23505") throw new StoreError("항목 id가 다른 공지와 겹쳐요");
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/**
 * 공유 열(share_id, share_expires_at)은 /api/share와 /api/share/stop만 바꾼다.
 * 일반 저장이 쓰면 낡은 캐시의 값(공유 전 상태)으로 공유를 지워 버린다(FR-32).
 */
function withoutShare<T extends object>(columns: T): Omit<T, "share_id" | "share_expires_at"> {
  const { share_id: _id, share_expires_at: _exp, ...rest } = columns as T & { share_id?: unknown; share_expires_at?: unknown };
  void _id;
  void _exp;
  return rest;
}

export function createSupabaseDb(client: SupabaseClient, userId: string): NoticeDb {
  const select = () => client.from("notices").select("*, items(*)");

  async function getNotice(id: string) {
    const row = check(await select().eq("id", id).maybeSingle<NoticeWithItems>());
    return row ? fromRows(row, row.items) : null;
  }

  return {
    async listNotices() {
      const rows = check(
        await select().order("created_at", { ascending: false }).returns<NoticeWithItems[]>(),
      );
      return (rows ?? []).map((row) => fromRows(row, row.items));
    },

    getNotice,

    async putNotice(notice) {
      // 서버 쪽이 더 늦게 고쳐졌다면 덮어쓰지 않는다 (마지막 수정 유지)
      const existing = check(
        await client.from("notices").select("updated_at").eq("id", notice.id).maybeSingle(),
      );
      if (!existing || Date.parse(existing.updated_at) <= Date.parse(notice.updatedAt)) {
        check(await client.from("notices").upsert(withoutShare(toNoticeRow(notice, userId)), { onConflict: "id" }));
        if (notice.items.length > 0) {
          check(
            await client
              .from("items")
              .upsert(
                notice.items.map((item, i) => toItemRow(notice.id, item, i, userId)),
                { onConflict: "notice_id,id" },
              ),
          );
        }
        // 빠진 항목은 지운다
        const keep = notice.items.map((i) => `"${i.id.replaceAll('"', '\\"')}"`).join(",");
        const stale = client.from("items").delete().eq("notice_id", notice.id);
        check(await (notice.items.length > 0 ? stale.not("id", "in", `(${keep})`) : stale));
      }
      return (await getNotice(notice.id))!;
    },

    async patchNotice(id, patch, updatedAt) {
      check(
        await client
          .from("notices")
          .update({ ...withoutShare(toNoticeColumns(patch)), updated_at: updatedAt })
          .eq("id", id)
          .lte("updated_at", updatedAt),
      );
      return getNotice(id);
    },

    async patchItem(noticeId, itemId, patch, updatedAt) {
      const changed = check(
        await client
          .from("items")
          .update(toItemColumns(patch))
          .eq("notice_id", noticeId)
          .eq("id", itemId)
          .select("id"),
      );
      if (!changed || changed.length === 0) return null;
      check(
        await client
          .from("notices")
          .update({ updated_at: updatedAt })
          .eq("id", noticeId)
          .lt("updated_at", updatedAt),
      );
      return getNotice(noticeId);
    },

    async deleteNotice(id) {
      check(await client.from("notices").delete().eq("id", id)); // items는 cascade
    },

    async deleteAll() {
      check(await client.from("notices").delete().eq("user_id", userId));
    },
  };
}
