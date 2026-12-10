// 테스트용 메모리 NoticeDb. 서버처럼 updatedAt이 더 새로운 쪽을 남긴다.
import type { Notice } from "@/lib/core/types";
import type { NoticeDb } from "./db";
import { StoreError } from "./repository";

export interface FakeDb extends NoticeDb {
  /** 서버에 저장된 공지 (테스트가 다른 기기의 변경을 흉내 낼 때 쓴다) */
  readonly rows: Map<string, Notice>;
  /** 앞으로 n번의 요청을 실패시킨다 (오프라인 흉내) */
  failNext(count: number): void;
  calls: number;
}

export function createFakeDb(rows: Map<string, Notice> = new Map()): FakeDb {
  let failures = 0;
  const db: FakeDb = {
    rows,
    calls: 0,
    failNext(count) {
      failures = count;
    },
    async listNotices() {
      enter();
      return [...rows.values()].map(clone);
    },
    async getNotice(id) {
      enter();
      return clone(rows.get(id) ?? null);
    },
    async putNotice(notice) {
      enter();
      // DB의 unique (user_id, id)처럼, 다른 공지가 이미 쓰는 항목 id는 받지 않는다 (D46)
      const taken = new Set([...rows.values()].filter((n) => n.id !== notice.id).flatMap((n) => n.items.map((i) => i.id)));
      if (notice.items.some((i) => taken.has(i.id))) throw new StoreError("항목 id가 다른 공지와 겹쳐요");
      const existing = rows.get(notice.id);
      if (!existing || existing.updatedAt <= notice.updatedAt) rows.set(notice.id, clone(notice)!);
      return clone(rows.get(notice.id))!;
    },
    async patchNotice(id, patch, updatedAt) {
      enter();
      const existing = rows.get(id);
      if (!existing) return null;
      if (existing.updatedAt <= updatedAt) rows.set(id, { ...existing, ...clone(patch), updatedAt });
      return clone(rows.get(id))!;
    },
    async patchItem(noticeId, itemId, patch, updatedAt) {
      enter();
      const existing = rows.get(noticeId);
      if (!existing || !existing.items.some((i) => i.id === itemId)) return null;
      rows.set(noticeId, {
        ...existing,
        updatedAt: existing.updatedAt > updatedAt ? existing.updatedAt : updatedAt,
        items: existing.items.map((i) => (i.id === itemId ? { ...i, ...clone(patch), id: itemId } : i)),
      });
      return clone(rows.get(noticeId))!;
    },
    async deleteNotice(id) {
      enter();
      rows.delete(id);
    },
    async deleteAll() {
      enter();
      rows.clear();
    },
  };

  function enter() {
    db.calls += 1;
    if (failures > 0) {
      failures -= 1;
      throw new Error("network");
    }
  }
  return db;
}

function clone<T>(value: T): T {
  return value === undefined || value === null ? value : structuredClone(value);
}
