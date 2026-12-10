"use client";

import { GENERIC_ERROR } from "@/lib/copy";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Notice } from "@/lib/core/types";
import { getRepository, StoreError, type NoticePatch, type NoticeRepository } from "@/lib/store";

const messageOf = (error: unknown) =>
  error instanceof StoreError ? error.message : GENERIC_ERROR;

/** 변경 함수는 성공하면 true, 실패하면 false를 주고 error에 안내 문구를 담는다 */
export function useNotices(repository: NoticeRepository = getRepository()) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [recovered, setRecovered] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRemoved, setLastRemoved] = useState<Notice | null>(null);
  // 화면이 다시 그려지기 전에도 되돌리기가 최신 값을 보게 한다
  const removedRef = useRef<Notice | null>(null);

  const keepRemoved = (notice: Notice | null) => {
    removedRef.current = notice;
    setLastRemoved(notice);
  };

  const refresh = useCallback(
    () =>
      repository.list().then(
        (result) => {
          setNotices(result.notices);
          setRecovered(result.recovered);
          setLoading(false);
        },
        (e: unknown) => {
          setError(messageOf(e));
          setLoading(false);
        },
      ),
    [repository],
  );

  useEffect(() => {
    void refresh();
    return repository.subscribe(() => void refresh());
  }, [repository, refresh]);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action();
      setError(null);
      await refresh();
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    }
  }

  return {
    notices,
    loading,
    recovered,
    error,
    lastRemoved,
    save: (notice: Notice) => run(() => repository.save(notice)),
    update: (id: string, patch: NoticePatch) => run(() => repository.update(id, patch)),
    remove: (id: string) =>
      run(async () => {
        const target = await repository.get(id);
        await repository.remove(id);
        if (target) keepRemoved(target);
      }),
    undoRemove: () =>
      run(async () => {
        const target = removedRef.current;
        if (!target) return;
        await repository.save(target);
        keepRemoved(null);
      }),
    acknowledgeRecovery: () => run(() => repository.acknowledgeRecovery()),
    toggleDone: (noticeId: string, itemId: string) =>
      run(async () => {
        const notice = await repository.get(noticeId);
        const item = notice?.items.find((i) => i.id === itemId);
        // 완료는 마감·할 일에만 있다 (FR-20). 없는 항목은 updateItem이 알려 준다
        if (item && item.type !== "deadline" && item.type !== "todo") return;
        await repository.updateItem(noticeId, itemId, { done: !item?.done });
      }),
  };
}
