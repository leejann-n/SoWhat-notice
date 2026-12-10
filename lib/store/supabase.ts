// 회원 저장소: NoticeRepository의 Supabase 구현 (FR-26).
// 낙관적 업데이트: 화면(캐시)을 먼저 바꾸고, 서버 저장이 끝내 실패하면 되돌린다.
import type { Notice } from "@/lib/core/types";
import type { NoticeDb } from "./db";
import {
  NotFoundError,
  StoreError,
  type NoticePatch,
  type NoticeRepository,
} from "./repository";
import { noticeSchema } from "./schema";

export const SAVE_FAILED_MESSAGE = "저장하지 못했어요. 잠시 후 다시 시도해 주세요";
export const MAX_RETRIES = 3;

export interface SupabaseRepositoryOptions {
  /** 재시도 사이 대기. 테스트에서 바꾼다 */
  sleep?: (ms: number) => Promise<void>;
  /** 재시도할 때마다 부른다 (attempt: 1부터). 약속형 문구(다시 시도하는 중임을 알리는 말)는 이 콜백으로 실제 재시도를 알릴 때만 쓴다 */
  onRetry?: (attempt: number) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createSupabaseRepository(
  db: NoticeDb,
  options: SupabaseRepositoryOptions = {},
): NoticeRepository {
  const sleep = options.sleep ?? defaultSleep;
  const cache = new Map<string, Notice>();
  let loaded = false;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((callback) => callback());

  const sorted = () =>
    [...cache.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  async function withRetry<T>(send: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await send();
      } catch (error) {
        if (error instanceof StoreError || attempt >= MAX_RETRIES) throw error;
        options.onRetry?.(attempt + 1);
        await sleep(500 * 2 ** attempt);
      }
    }
  }

  /** 캐시를 먼저 바꾸고 서버에 보낸다. 실패하면 이전 값으로 되돌리고 안내 문구 오류를 던진다 */
  async function commit(
    id: string,
    optimistic: Notice | null,
    send: () => Promise<Notice | null>,
  ): Promise<Notice | null> {
    const previous = cache.get(id);
    if (optimistic) cache.set(id, optimistic);
    else cache.delete(id);
    notify();
    try {
      const saved = await withRetry(send);
      if (saved) cache.set(id, saved);
      else cache.delete(id);
      notify();
      return saved;
    } catch (error) {
      if (previous) cache.set(id, previous);
      else cache.delete(id);
      notify();
      if (error instanceof StoreError) throw error;
      throw new StoreError(SAVE_FAILED_MESSAGE, { cause: error });
    }
  }

  async function current(id: string): Promise<Notice> {
    const cached = cache.get(id);
    if (cached) return cached;
    const fetched = await db.getNotice(id).catch((cause: unknown) => {
      throw new StoreError(SAVE_FAILED_MESSAGE, { cause });
    });
    if (!fetched) throw new NotFoundError();
    cache.set(id, fetched);
    return fetched;
  }

  const now = () => new Date().toISOString();

  return {
    async list() {
      try {
        const notices = await db.listNotices();
        cache.clear();
        notices.forEach((notice) => cache.set(notice.id, notice));
        loaded = true;
      } catch (cause) {
        // 오프라인이어도 마지막으로 본 목록은 보여 준다
        if (!loaded) throw new StoreError("공지를 불러오지 못했어요. 다시 시도해 주세요", { cause });
      }
      return { notices: sorted(), recovered: false };
    },

    async get(id) {
      try {
        const notice = await db.getNotice(id);
        if (notice) cache.set(id, notice);
        return notice;
      } catch {
        return cache.get(id) ?? null;
      }
    },

    async save(notice) {
      const valid = noticeSchema.parse(notice);
      await commit(valid.id, valid, () => db.putNotice(valid));
    },

    async update(id, patch: NoticePatch) {
      const base = await current(id);
      const next = noticeSchema.parse({ ...base, ...patch, id, updatedAt: patch.updatedAt ?? now() });
      const { items, ...fields } = patch;
      const saved = await commit(id, next, () =>
        items ? db.putNotice(next) : db.patchNotice(id, { ...fields, updatedAt: next.updatedAt }, next.updatedAt),
      );
      if (!saved) throw new NotFoundError();
      return saved;
    },

    async remove(id) {
      if (!cache.has(id) && loaded) return;
      await commit(id, null, async () => {
        await db.deleteNotice(id);
        return null;
      });
    },

    async updateItem(noticeId, itemId, patch) {
      const base = await current(noticeId);
      if (!base.items.some((i) => i.id === itemId)) throw new NotFoundError();
      const updatedAt = now();
      const next = noticeSchema.parse({
        ...base,
        updatedAt,
        items: base.items.map((i) => (i.id === itemId ? { ...i, ...patch, id: itemId } : i)),
      });
      const saved = await commit(noticeId, next, async () => {
        const result = await db.patchItem(noticeId, itemId, patch, updatedAt);
        if (!result) throw new NotFoundError();
        return result;
      });
      return saved!;
    },

    async clearAll() {
      const snapshot = new Map(cache);
      cache.clear();
      notify();
      try {
        await withRetry(() => db.deleteAll());
      } catch (cause) {
        snapshot.forEach((notice, id) => cache.set(id, notice));
        notify();
        throw new StoreError(SAVE_FAILED_MESSAGE, { cause });
      }
    },

    async acknowledgeRecovery() {
      // 깨진 데이터 복구는 게스트(localStorage)에만 있는 개념이다
    },

    subscribe(callback) {
      listeners.add(callback);
      // 다른 기기의 변경은 앱으로 돌아왔을 때(포커스) 다시 불러온다
      const onFocus = () => callback();
      const onVisible = () => {
        if (document.visibilityState === "visible") callback();
      };
      if (typeof window !== "undefined") {
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onVisible);
      }
      return () => {
        listeners.delete(callback);
        if (typeof window !== "undefined") {
          window.removeEventListener("focus", onFocus);
          document.removeEventListener("visibilitychange", onVisible);
        }
      };
    },
  };
}
