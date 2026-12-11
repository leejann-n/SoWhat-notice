"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SaveHint } from "@/components/auth/SaveHint";
import { PrivacyLink } from "@/components/PrivacyLink";
import { TourLink } from "@/components/TourLink";
import { BottomSheet, Skeleton, Toast } from "@/components/ui";
import { CalendarMenu } from "@/components/notice/CalendarMenu";
import { MemoActions, MemoBody } from "@/components/notice/MemoBody";
import { MemoPanel } from "@/components/notice/MemoPanel";
import { AUTOSAVE_MS } from "@/hooks/useNoticeDraft";
import { useNotices } from "@/hooks/useNotices";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { rememberHomeHint } from "@/lib/client/homeHint";
import { todayInSeoul } from "@/lib/core/dates";
import {
  filterEntries,
  greetingText,
  summarize,
  toEntries,
  type HomeEntry,
  type HomeFilter,
} from "@/lib/core/home";
import { editItem, removeItem, restoreItem, type Draft } from "@/lib/core/items";
import { sortItems } from "@/lib/core/sort";
import type { Item, Notice } from "@/lib/core/types";
import { loadPrefs, savePrefs, type Prefs } from "@/lib/store/local";
import { CalendarView } from "./CalendarView";
import { ClearAll } from "./ClearAll";
import { FilterBar, type HomeView } from "./FilterBar";
import { Greeting } from "./Greeting";
import { HomeEmpty } from "./HomeEmpty";
import { NoticeList } from "./NoticeList";
import { SummaryTiles } from "./SummaryTiles";
import { BottomTabBar, TopNav } from "./TopNav";
import { TodoList } from "./TodoList";

const HOLD_MS = 700; // 체크한 카드는 도장이 찍히는 동안 제자리에 두었다가 아래로 내려간다
const DEFAULT_PREFS: Prefs = { types: [], hideDone: false, view: "list" };

const keyOf = (entry: { noticeId: string; item: { id: string } }) => `${entry.noticeId}:${entry.item.id}`;

interface ToastState {
  id: number;
  message: string;
  undo: () => void;
}

/** 홈 (7.1·7.2 · FR-18~23): 인사 · 요약 · 목록/달력 · 내 공지 */
export function HomeScreen({ name }: { name?: string }) {
  const router = useRouter();
  const { notices, loading, recovered, error, update, remove, undoRemove, toggleDone, acknowledgeRecovery } =
    useNotices();
  const wide = useMediaQuery("(min-width: 640px)", true);
  const [now] = useState(() => new Date());
  const today = todayInSeoul(now);

  const [prefs, setPrefsState] = useState<Prefs>(() =>
    typeof window === "undefined" ? DEFAULT_PREFS : loadPrefs(),
  );
  const [holding, setHolding] = useState<ReadonlySet<string>>(new Set());
  const [memoKey, setMemoKey] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // 타이머 안에서도 최신 값을 쓰도록 ref에 둔다
  const latest = useRef({ notices, update });
  useEffect(() => void (latest.current = { notices, update }));
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingNote = useRef<{ noticeId: string; itemId: string; text: string } | null>(null);
  const toastCount = useRef(0);

  const setPrefs = (next: Prefs) => {
    setPrefsState(next);
    savePrefs(next);
  };
  const filter: HomeFilter = { types: prefs.types, hideDone: prefs.hideDone };

  const allEntries = useMemo(() => toEntries(notices), [notices]);
  const summary = useMemo(() => summarize(allEntries, now), [allEntries, now]);

  // 목록 순서(FR-18). 방금 체크한 카드는 잠시 안 끝난 것으로 보고 제자리에 둔다
  const entries = useMemo(() => {
    const real = new Map(allEntries.map((e) => [keyOf(e), e]));
    const view = allEntries.map((e) =>
      holding.has(keyOf(e)) ? { ...e, item: { ...e.item, done: false } } : e,
    );
    return sortItems(filterEntries(view, filter), now).map((e) => real.get(keyOf(e))!);
    // filter는 prefs에서 매번 새로 만든 객체라 값으로 비교한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allEntries, holding, prefs.types, prefs.hideDone, now]);

  const memoEntry = memoKey ? (allEntries.find((e) => keyOf(e) === memoKey) ?? null) : null;

  const showToast = (message: string, undo: () => void) =>
    setToast({ id: ++toastCount.current, message, undo });

  const writeNote = useCallback(() => {
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = null;
    const pending = pendingNote.current;
    pendingNote.current = null;
    if (!pending) return;
    const notice = latest.current.notices.find((n) => n.id === pending.noticeId);
    if (!notice) return;
    const items = notice.items.map((i) =>
      i.id === pending.itemId ? { ...i, memo: { ...i.memo, note: pending.text || undefined } } : i,
    );
    void latest.current.update(notice.id, { items });
  }, []);

  function onToggle(entry: HomeEntry) {
    if (!entry.item.done && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      const key = keyOf(entry);
      setHolding((set) => new Set(set).add(key));
      setTimeout(
        () =>
          setHolding((set) => {
            const next = new Set(set);
            next.delete(key);
            return next;
          }),
        HOLD_MS,
      );
    }
    void toggleDone(entry.noticeId, entry.item.id);
  }

  function closeMemo() {
    writeNote();
    setMemoKey(null);
    setNotes({});
  }

  function onNote(entry: HomeEntry, text: string) {
    setNotes((n) => ({ ...n, [keyOf(entry)]: text }));
    pendingNote.current = { noticeId: entry.noticeId, itemId: entry.item.id, text };
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(writeNote, AUTOSAVE_MS);
  }

  /** 홈에는 원문이 없어서, 그 공지의 결과 화면으로 가서 근거 하이라이트로 스크롤한다 */
  function showSource(entry: HomeEntry) {
    writeNote();
    router.push(`/notice/${entry.noticeId}?item=${encodeURIComponent(entry.item.id)}`);
  }

  const noticeOf = (id: string): Notice | undefined => latest.current.notices.find((n) => n.id === id);

  function submitEdit(entry: HomeEntry, draft: Draft) {
    const notice = noticeOf(entry.noticeId);
    if (!notice) return;
    void update(notice.id, { items: editItem(notice.items, entry.item.id, draft) });
    setEditingId(null);
  }

  function removeEntry(entry: HomeEntry) {
    const notice = noticeOf(entry.noticeId);
    const removed = notice && removeItem(notice.items, entry.item.id);
    if (!notice || !removed) return;
    void update(notice.id, { items: removed.items });
    if (memoKey === keyOf(entry)) closeMemo();
    if (editingId === entry.item.id) setEditingId(null);
    const { item, index } = removed;
    showToast("삭제했어요", () => restoreEntry(notice.id, item, index));
  }

  function restoreEntry(noticeId: string, item: Item, index: number) {
    const notice = noticeOf(noticeId);
    if (notice) void latest.current.update(noticeId, { items: restoreItem(notice.items, item, index) });
  }

  function deleteNotice(notice: Notice) {
    void remove(notice.id).then(() => showToast("공지를 삭제했어요", () => void undoRemove()));
  }

  const memoItem =
    memoEntry && notes[keyOf(memoEntry)] !== undefined
      ? { ...memoEntry.item, memo: { ...memoEntry.item.memo, note: notes[keyOf(memoEntry)] || undefined } }
      : (memoEntry?.item ?? null);

  const memoBody = memoEntry && memoItem && (
    <MemoBody
      item={memoItem}
      noticeTitle={memoEntry.noticeTitle.trim() || "제목 없는 공지"}
      now={now}
      onNote={(text) => onNote(memoEntry, text)}
      onShowSource={() => showSource(memoEntry)}
    />
  );
  const memoActions = memoEntry && memoItem && (
    <MemoActions
      done={memoItem.done}
      onToggleDone={() => onToggle(memoEntry)}
      calendar={
        <CalendarMenu
          notice={notices.find((n) => n.id === memoEntry.noticeId) ?? { id: memoEntry.noticeId, title: memoEntry.noticeTitle, items: [memoItem] }}
          items={[memoItem]}
          placement="up"
          className="flex-1"
        />
      }
      // 좁은 화면은 카드에 ✎·✕가 없어서 메모 아래 [수정]·[삭제]로 한다 (D38)
      onEdit={
        wide || prefs.view !== "list"
          ? undefined
          : () => {
              closeMemo();
              setEditingId(memoEntry.item.id);
            }
      }
      onDelete={wide ? undefined : () => removeEntry(memoEntry)}
    />
  );

  const empty = !loading && notices.length === 0;

  // 다음 방문의 첫 화면 뼈대를 고르는 힌트 (D58)
  useEffect(() => {
    if (!loading && !error) rememberHomeHint(notices.length === 0);
  }, [loading, error, notices.length]);

  return (
    <>
      <TopNav />
      <main id="main-content" className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-6 pb-28 sm:px-6 sm:pb-12">
        <SaveHint />
        {recovered && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-risk-s px-4 py-3 text-[15px]"
          >
            <p className="break-keep">저장된 데이터를 읽지 못해서 따로 보관해 두고 새로 시작했어요</p>
            <button type="button" onClick={() => void acknowledgeRecovery()} className="font-bold underline">
              확인
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-[10px] bg-deadline-s px-4 py-3 text-[15px]">
            {error}
          </p>
        )}

        {/* 서버 HTML의 첫 화면 뼈대 (D58): 공지가 없는 사람용(진짜 빈 상태와 같은 요소)과 있는 사람용 중 하나만 보인다 */}
        {(loading || empty) && <HomeEmpty loading={loading} />}

        {loading && (
          <div data-home-shell="data" aria-busy="true" aria-label="불러오는 중이에요" className="space-y-4">
            <Greeting text="오늘 할 일을 확인하고 있어요" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        )}

        {!loading && !empty && (
          <>
            <Greeting text={greetingText(summary, name)} />
            <SummaryTiles summary={summary} />
            <FilterBar
              view={prefs.view}
              filter={filter}
              onView={(view: HomeView) => setPrefs({ ...prefs, view })}
              onFilter={(next) => setPrefs({ ...prefs, types: next.types, hideDone: next.hideDone })}
            />
            <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="min-w-0">
                {prefs.view === "list" ? (
                  <TodoList
                    entries={entries}
                    now={now}
                    editingId={editingId}
                    onToggle={onToggle}
                    onOpen={(entry) => setMemoKey(keyOf(entry))}
                    onEdit={wide ? (entry) => setEditingId(entry.item.id) : undefined}
                    onDelete={wide ? removeEntry : undefined}
                    onSubmitEdit={submitEdit}
                    onCancelEdit={() => setEditingId(null)}
                  />
                ) : (
                  <CalendarView
                    entries={entries}
                    today={today}
                    compact={!wide}
                    now={now}
                    onToggle={onToggle}
                    onOpen={(entry) => setMemoKey(keyOf(entry))}
                  />
                )}
              </div>
              <NoticeList notices={notices} onDelete={deleteNotice} />
            </div>
          </>
        )}

        <footer className="flex flex-col items-center gap-3 pt-6 text-center">
          {!loading && !empty && <ClearAll />}
          <div className="flex items-center gap-4">
            <PrivacyLink />
            <TourLink />
          </div>
        </footer>
      </main>
      <BottomTabBar />

      {wide && memoEntry && (
        <div className="pointer-events-none fixed inset-0 z-30 [&>aside]:pointer-events-auto">
          <MemoPanel onClose={closeMemo} footer={memoActions}>
            {memoBody}
          </MemoPanel>
        </div>
      )}
      {!wide && (
        <BottomSheet open={memoEntry !== null} onClose={closeMemo} title="할 일 메모" className="h-[70dvh]">
          {memoBody}
          <div className="mt-5">{memoActions}</div>
        </BottomSheet>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 sm:bottom-6">
          <div className="pointer-events-auto w-full max-w-[420px]">
            <Toast key={toast.id} message={toast.message} onAction={toast.undo} onClose={() => setToast(null)} />
          </div>
        </div>
      )}
    </>
  );
}
