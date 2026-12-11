"use client";

import { nanoid } from "nanoid";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, BottomSheet, SegmentedControl, Toast } from "@/components/ui";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useNoticeDraft } from "@/hooks/useNoticeDraft";
import { setFlash } from "@/lib/client/flash";
import { armSaveHint } from "@/lib/client/saveHint";
import { loadPending } from "@/lib/client/pending";
import { acknowledgeItem, addItem, editItem, removeItem, restoreItem, type Draft } from "@/lib/core/items";
import type { Item } from "@/lib/core/types";
import { ItemEditor } from "./ItemEditor";
import { ItemGroups } from "./ItemGroups";
import { MemoActions, MemoBody } from "./MemoBody";
import { MemoPanel } from "./MemoPanel";
import { CalendarMenu } from "./CalendarMenu";
import { NoticeHeader } from "./NoticeHeader";
import { ShareMenu } from "./ShareMenu";
import { SourcePane } from "./SourcePane";
import { useLeaveGuard } from "./useLeaveGuard";

const FLASH_MS = 1500;
const UNDO_MS = 5000;
const LEAVE_MESSAGE = "저장하지 않고 나갈까요?";

type Tab = "cards" | "source";
interface FocusRequest {
  target: "source" | "card";
  id: string;
  n: number;
}

/** 결과 화면 (7.5 · FR-14~17 · FR-35). 원문 ↔ 카드를 근거 하이라이트로 잇는다 */
export function NoticeResult({ id }: { id: string }) {
  const router = useRouter();
  const { notice, status, persisted, error, change, save } = useNoticeDraft(id);
  const wide = useMediaQuery("(min-width: 640px)", true);
  const [now] = useState(() => new Date());

  const [tab, setTab] = useState<Tab>("cards");
  const [memoId, setMemoId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [reviewOpenId, setReviewOpenId] = useState<string | null>(null);
  const [flashIds, setFlashIds] = useState<ReadonlySet<string>>(new Set());
  const [undo, setUndo] = useState<{ item: Item; index: number } | null>(null);
  const [saving, setSaving] = useState(false);

  const sourceRef = useRef<HTMLDivElement>(null);
  const request = useRef<FocusRequest | null>(null);
  const [requestN, setRequestN] = useState(0);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (flashTimer.current && clearTimeout(flashTimer.current)), []);

  useLeaveGuard(status === "ready" && !persisted, LEAVE_MESSAGE);

  const items = useMemo(() => notice?.items ?? [], [notice]);
  const reviewItems = items.filter((i) => i.needsReview);
  const memoItem = items.find((i) => i.id === memoId) ?? null;
  const isExample = status === "ready" && !persisted && loadPending(id)?.example === true;

  /** 강조는 지금 시작해서 1.5초 뒤에 끈다. 스크롤은 화면(탭)이 바뀐 다음 그려진 뒤에 한다 */
  const focusOn = useCallback((target: FocusRequest["target"], ids: string[]) => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
    setFlashIds(new Set(ids));
    flashTimer.current = setTimeout(() => setFlashIds(new Set()), FLASH_MS);
    request.current = { target, id: ids[0], n: Date.now() };
    setRequestN((n) => n + 1);
  }, []);

  useEffect(() => {
    const req = request.current;
    if (!req) return;
    request.current = null;
    const el =
      req.target === "source"
        ? sourceRef.current?.querySelector(`[data-evidence~="${req.id}"]`)
        : document.getElementById(`card-${req.id}`);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }, [requestN]);

  // 홈의 메모에서 [원문에서 보기]로 오면(?item=) 그 항목의 근거 하이라이트로 간다 (FR-21)
  const deepLink = useRef<string | null>(null);
  useEffect(() => {
    deepLink.current = new URLSearchParams(window.location.search).get("item");
  }, []);
  useEffect(() => {
    if (status !== "ready" || !deepLink.current) return;
    const target = items.find((i) => i.id === deepLink.current);
    deepLink.current = null;
    if (target) showSource(target);
  });

  // 카드를 누르면: 데스크톱은 원문 근거로 이동 + 메모 패널, 모바일은 메모 시트 (D36)
  function openCard(itemId: string) {
    const item = items.find((i) => i.id === itemId);
    if (!item) return;
    setMemoId(itemId);
    if (wide && item.evidence) focusOn("source", [itemId]);
  }

  function showSource(item: Item) {
    if (!item.evidence) return;
    if (!wide) {
      setMemoId(null);
      setTab("source");
    }
    focusOn("source", [item.id]);
  }

  // 원문 하이라이트를 누르면 해당 카드로 (메모는 열지 않는다)
  function selectEvidence(ids: string[]) {
    if (!wide) setTab("cards");
    focusOn("card", ids);
  }

  function goFirstReview() {
    const first = reviewItems[0];
    if (!first) return;
    if (!wide) setTab("cards");
    setReviewOpenId(first.id);
    focusOn("card", [first.id]);
  }

  const patchItems = (fn: (items: Item[]) => Item[]) => change((n) => ({ ...n, items: fn(n.items) }));

  function remove(itemId: string) {
    const removed = removeItem(items, itemId);
    if (!removed) return;
    patchItems(() => removed.items);
    setUndo({ item: removed.item, index: removed.index });
    if (memoId === itemId) setMemoId(null);
    if (editingId === itemId) setEditingId(null);
  }

  function startEdit(itemId: string) {
    setAdding(false);
    setEditingId(itemId);
  }

  function submitAdd(draft: Draft) {
    patchItems((list) => addItem(list, nanoid(10), draft));
    setAdding(false);
  }

  function submitEdit(itemId: string, draft: Draft) {
    patchItems((list) => editItem(list, itemId, draft));
    setEditingId(null);
  }

  const setNote = (itemId: string, text: string) =>
    patchItems((list) =>
      list.map((i) => (i.id === itemId ? { ...i, memo: { ...i.memo, note: text || undefined } } : i)),
    );

  const toggleDone = (itemId: string) =>
    patchItems((list) => list.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)));

  async function onSave() {
    setSaving(true);
    const ok = await save();
    if (ok) {
      setFlash("저장했어요");
      armSaveHint(); // 게스트가 처음 저장하면 홈에서 로그인 안내를 한 번 보여 준다 (D44)
      router.push("/");
    } else {
      setSaving(false);
    }
  }

  function onLeave(event: React.MouseEvent) {
    if (!persisted && !window.confirm(LEAVE_MESSAGE)) event.preventDefault();
  }

  if (status === "loading") {
    return (
      <main id="main-content" className="grid min-h-dvh place-items-center text-[15px] text-ink-2" aria-busy="true">
        불러오는 중이에요
      </main>
    );
  }
  if (status === "missing" || !notice) {
    return (
      <main id="main-content" className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="space-y-3">
          <h1 className="text-[18px] font-bold">{error ?? "공지를 찾지 못했어요"}</h1>
          <p className="text-[15px] text-ink-2">새 공지에서 다시 정리해 보세요</p>
          <Button onClick={() => router.push("/new")}>＋ 새 공지</Button>
        </div>
      </main>
    );
  }

  const memoBody = memoItem && (
    <MemoBody
      item={memoItem}
      noticeTitle={notice.title.trim() || "제목 없는 공지"}
      now={now}
      onNote={(text) => setNote(memoItem.id, text)}
      onShowSource={() => showSource(memoItem)}
    />
  );
  const memoActions = memoItem && (
    <MemoActions
      done={memoItem.done}
      onToggleDone={() => toggleDone(memoItem.id)}
      calendar={<CalendarMenu notice={notice} items={[memoItem]} placement="up" className="flex-1" />}
      onEdit={
        wide
          ? undefined
          : () => {
              setMemoId(null);
              startEdit(memoItem.id);
            }
      }
      onDelete={wide ? undefined : () => remove(memoItem.id)}
    />
  );

  // 좁은 화면에서도 두 쪽을 모두 그려 두고 안 보는 쪽만 숨긴다(스크롤 위치를 지키려고)
  const cardsHidden = !wide && tab !== "cards";
  const sourceHidden = !wide && tab !== "source";

  return (
    <main id="main-content" className="flex h-dvh flex-col">
      <NoticeHeader
        title={notice.title}
        reviewCount={reviewItems.length}
        showSave={wide}
        saving={saving}
        onTitle={(title) => change((n) => ({ ...n, title }))}
        onReview={goFirstReview}
        onSave={onSave}
        calendar={<CalendarMenu notice={notice} items={items} />}
        share={
          <ShareMenu
            noticeId={notice.id}
            persisted={persisted}
            shareId={notice.shareId}
            shareExpiresAt={notice.shareExpiresAt}
            onChange={(share) => change((n) => ({ ...n, shareId: share.shareId, shareExpiresAt: share.shareExpiresAt }))}
          />
        }
        onLeave={onLeave}
      />
      {isExample && (
        <p role="status" className="shrink-0 bg-lime-s px-4 py-2 text-[13px] font-semibold text-ink sm:px-6">
          예시 결과예요. AI가 잠시 응답하지 않아 미리 저장해 둔 결과를 보여 드려요
        </p>
      )}
      {error && (
        <p role="alert" className="shrink-0 bg-risk-s px-4 py-2 text-[13px] font-semibold text-ink sm:px-6">
          저장하지 못했어요. {error}
        </p>
      )}

      {!wide && (
        <div className="flex shrink-0 justify-center border-b border-line bg-surface px-4 py-2">
          <SegmentedControl
            label="보기"
            value={tab}
            onChange={setTab}
            options={[
              { value: "cards", label: `할 일 ${items.length}` },
              { value: "source", label: "원문" },
            ]}
          />
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div
          ref={sourceRef}
          data-testid="source-scroll"
          hidden={sourceHidden}
          className="min-w-0 overflow-y-auto p-4 sm:w-[52%] sm:shrink-0 sm:border-r sm:border-line sm:p-6 max-sm:flex-1 [&[hidden]]:hidden"
        >
          <SourcePane notice={notice} items={items} flashIds={flashIds} onSelect={selectEvidence} />
        </div>

        <div hidden={cardsHidden} className="relative min-w-0 flex-1 [&[hidden]]:hidden">
          <div data-testid="cards-scroll" // relative: 안의 sr-only(absolute) 글자가 스크롤 영역 밖으로 새어 문서가 늘어나지 않게 한다
              className="relative h-full overflow-y-auto p-4 pb-24 sm:p-6">
            <div className="space-y-6">
              <ItemGroups
                items={items}
                now={now}
                editingId={editingId}
                reviewOpenId={reviewOpenId}
                flashIds={flashIds}
                onOpen={openCard}
                onToggle={toggleDone}
                onEdit={wide ? startEdit : undefined}
                onDelete={wide ? remove : undefined}
                onReview={(itemId) => setReviewOpenId((open) => (open === itemId ? null : itemId))}
                onAcknowledge={(itemId) => {
                  patchItems((list) => acknowledgeItem(list, itemId));
                  setReviewOpenId(null);
                }}
                onSubmitEdit={submitEdit}
                onCancelEdit={() => setEditingId(null)}
              />
              {items.length === 0 && !adding && (
                <p className="text-[15px] text-ink-2">정리된 항목이 없어요. 직접 추가해 보세요</p>
              )}
              {adding ? (
                <ItemEditor mode="add" onSubmit={submitAdd} onCancel={() => setAdding(false)} />
              ) : (
                <Button
                  variant="line"
                  className="w-full border-dashed"
                  onClick={() => {
                    setEditingId(null);
                    setAdding(true);
                  }}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  항목 직접 추가
                </Button>
              )}
            </div>
          </div>
          {wide && memoItem && (
            <MemoPanel onClose={() => setMemoId(null)} footer={memoActions}>
              {memoBody}
            </MemoPanel>
          )}
        </div>
      </div>

      {!wide && (
        <div className="shrink-0 border-t border-line bg-surface px-4 py-3">
          <Button className="w-full" onClick={onSave} disabled={saving}>
            저장
          </Button>
        </div>
      )}

      {!wide && (
        <BottomSheet
          open={memoItem !== null}
          onClose={() => setMemoId(null)}
          title="할 일 메모"
          className="h-[70dvh]"
        >
          {memoBody}
          <div className="mt-5">{memoActions}</div>
        </BottomSheet>
      )}

      {undo && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 sm:bottom-6">
          <div className="pointer-events-auto w-full max-w-[420px]">
            <Toast
              message="삭제했어요"
              duration={UNDO_MS}
              onAction={() => patchItems((list) => restoreItem(list, undo.item, undo.index))}
              onClose={() => setUndo(null)}
            />
          </div>
        </div>
      )}
    </main>
  );
}
