"use client";

import { GENERIC_ERROR } from "@/lib/copy";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Notice } from "@/lib/core/types";
import { loadPending } from "@/lib/client/pending";
import { getRepository, StoreError, type NoticeRepository } from "@/lib/store";

export const NO_TITLE = "제목 없는 공지";
export const AUTOSAVE_MS = 500;

export type DraftStatus = "loading" | "ready" | "missing";

const messageOf = (error: unknown) =>
  error instanceof StoreError ? error.message : GENERIC_ERROR;

/**
 * 결과 화면이 고치는 공지 한 건 (FR-16·17).
 * - 저장된 공지(저장소에 있음): 고칠 때마다 0.5초 뒤 자동 저장
 * - 저장 전 공지(임시 결과 D33): 화면에서만 고치고 save()를 불러야 저장
 */
export function useNoticeDraft(id: string, repository: NoticeRepository = getRepository()) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [status, setStatus] = useState<DraftStatus>("loading");
  const [persisted, setPersisted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const latest = useRef<Notice | null>(null);
  const persistedRef = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void repository.get(id).then(
      (stored) => {
        if (cancelled) return;
        const pending = stored ? null : loadPending(id);
        const found: Notice | null =
          stored ??
          (pending
            ? {
                id,
                title: pending.result.title,
                rawText: pending.result.rawText,
                noticeDate: pending.noticeDate,
                items: pending.result.items,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                source: pending.source,
              }
            : null);
        latest.current = found;
        persistedRef.current = stored !== null;
        setNotice(found);
        setPersisted(stored !== null);
        setStatus(found ? "ready" : "missing");
      },
      (e: unknown) => {
        if (cancelled) return;
        setError(messageOf(e));
        setStatus("missing");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id, repository]);

  /** 저장된 공지의 현재 상태를 저장소에 쓴다. 성공하면 true */
  const write = useCallback(async (): Promise<boolean> => {
    timer.current = null;
    const current = latest.current;
    if (!current || !persistedRef.current) return true;
    try {
      await repository.update(id, { title: current.title.trim() || NO_TITLE, items: current.items });
      setError(null);
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    }
  }, [id, repository]);

  /** 대기 중인 자동 저장이 있으면 바로 저장한다 */
  const flush = useCallback(async () => {
    if (timer.current === null) return;
    clearTimeout(timer.current);
    await write();
  }, [write]);

  // 화면을 떠날 때 0.5초를 기다리지 않고 저장한다
  useEffect(() => () => void flush(), [flush]);

  const change = useCallback(
    (fn: (notice: Notice) => Notice) => {
      const current = latest.current;
      if (!current) return;
      const next = fn(current);
      latest.current = next;
      setNotice(next);
      if (persistedRef.current) {
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = setTimeout(() => void write(), AUTOSAVE_MS);
      }
    },
    [write],
  );

  /** [저장]: 저장 전 공지는 처음 저장하고, 저장된 공지는 대기 중인 수정을 마무리한다. 성공하면 true */
  const save = useCallback(async (): Promise<boolean> => {
    const current = latest.current;
    if (!current) return false;
    try {
      if (persistedRef.current) {
        if (timer.current !== null) clearTimeout(timer.current);
        return await write();
      } else {
        const next = {
          ...current,
          title: current.title.trim() || NO_TITLE,
          updatedAt: new Date().toISOString(),
        };
        await repository.save(next);
        latest.current = next;
        persistedRef.current = true;
        setNotice(next);
        setPersisted(true);
      }
      setError(null);
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    }
  }, [repository, write]);

  return { notice, status, persisted, error, change, save };
}
