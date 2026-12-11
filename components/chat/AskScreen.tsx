"use client";

import { GENERIC_ERROR } from "@/lib/copy";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BottomTabBar, TopNav } from "@/components/home/TopNav";
import { CalendarMenu } from "@/components/notice/CalendarMenu";
import { MemoActions, MemoBody } from "@/components/notice/MemoBody";
import { MemoPanel } from "@/components/notice/MemoPanel";
import { BottomSheet, Mascot, Skeleton } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { AUTOSAVE_MS } from "@/hooks/useNoticeDraft";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useNotices } from "@/hooks/useNotices";
import type { ChatMessage } from "@/lib/chat/protocol";
import { askChat, buildChatRequest, ChatCancelled, ChatFailure, type ChatStageName } from "@/lib/client/chat";
import { sourceChips, suggestQuestions, type ChatCitation } from "@/lib/core/chat";
import {
  AnswerCards,
  AssistantBubble,
  ChatInput,
  SourceChips,
  UserBubble,
  type AnswerCard,
} from "./ChatParts";

const STAGE_TEXT: Record<ChatStageName | "start", string> = {
  start: "공지에서 찾는 중이에요",
  search: "공지에서 찾는 중이에요",
  answer: "답을 정리하고 있어요",
};

interface Turn {
  id: number;
  role: "user" | "assistant";
  text: string;
  itemIds?: string[];
  citations?: ChatCitation[];
  /** 실패한 답. 대화 기록(history)에 넣지 않는다 */
  failed?: boolean;
  /** 다시 시도할 질문 (실패했고 다시 해 볼 만할 때) */
  retry?: string;
}

/** 서버에 보낼 대화 기록: 실패한 답과 그 질문은 뺀다 */
function historyOf(turns: Turn[]): ChatMessage[] {
  return turns.flatMap((turn, i) =>
    turn.failed || turns[i + 1]?.failed ? [] : [{ role: turn.role, text: turn.text }],
  );
}

/** 쭉이에게 묻기 (7.7 · FR-36·37): 추천 질문 · 대화 · 카드 · 출처 칩 */
export function AskScreen() {
  const router = useRouter();
  const { notices, loading, update, toggleDone } = useNotices();
  const wide = useMediaQuery("(min-width: 1024px)", true);
  const [now] = useState(() => new Date());
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [stage, setStage] = useState<ChatStageName | "start" | null>(null);
  const [memoKey, setMemoKey] = useState<{ noticeId: string; itemId: string } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const turnCount = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingNote = useRef<{ noticeId: string; itemId: string; text: string } | null>(null);
  const latest = useRef({ notices, update });
  useEffect(() => void (latest.current = { notices, update }));
  useEffect(() => () => abort.current?.abort(), []);

  const empty = !loading && notices.length === 0;
  const busy = stage !== null;
  const suggestions = useMemo(() => suggestQuestions(notices, now), [notices, now]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, stage]);

  async function send(question: string, retryOf?: number) {
    const q = question.trim();
    if (!q || busy) return;
    // 실패한 답을 다시 시도할 때는 그 질문·실패 답을 걷어 내고 새로 묻는다
    const base = retryOf === undefined ? turns : turns.slice(0, turns.findIndex((t) => t.id === retryOf) - 1);
    const history = historyOf(base);
    const asked: Turn = { id: ++turnCount.current, role: "user", text: q };
    setTurns([...base, asked]);
    setDraft("");
    setStage("start");

    const controller = new AbortController();
    abort.current = controller;
    try {
      const answer = await askChat(buildChatRequest(latest.current.notices, q, history), {
        signal: controller.signal,
        onStage: setStage,
      });
      setTurns((list) => [
        ...list,
        { id: ++turnCount.current, role: "assistant", text: answer.text, itemIds: answer.item_ids, citations: answer.citations },
      ]);
    } catch (error) {
      if (error instanceof ChatCancelled) return;
      const message = error instanceof ChatFailure ? error.message : GENERIC_ERROR;
      const retryable = !(error instanceof ChatFailure && error.code === "RATE_LIMITED");
      setTurns((list) => [
        ...list,
        { id: ++turnCount.current, role: "assistant", text: message, failed: true, ...(retryable && { retry: q }) },
      ]);
    } finally {
      setStage(null);
    }
  }

  // 카드는 저장된 데이터에서 다시 찾는다. 그사이 지워진 항목은 빠진다
  const cardsOf = (turn: Turn): AnswerCard[] =>
    (turn.itemIds ?? []).flatMap((id) => {
      for (const notice of notices) {
        const item = notice.items.find((i) => i.id === id);
        if (item) return [{ noticeId: notice.id, noticeTitle: notice.title, item }];
      }
      return [];
    });

  const memoNotice = memoKey ? notices.find((n) => n.id === memoKey.noticeId) : undefined;
  const memoStored = memoNotice?.items.find((i) => i.id === memoKey?.itemId);
  const noteKey = memoKey ? `${memoKey.noticeId}:${memoKey.itemId}` : "";
  const memoItem =
    memoStored && notes[noteKey] !== undefined
      ? { ...memoStored, memo: { ...memoStored.memo, note: notes[noteKey] || undefined } }
      : memoStored;

  function writeNote() {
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
  }
  function closeMemo() {
    writeNote();
    setMemoKey(null);
    setNotes({});
  }
  function onNote(text: string) {
    if (!memoKey) return;
    setNotes((n) => ({ ...n, [noteKey]: text }));
    pendingNote.current = { ...memoKey, text };
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(writeNote, AUTOSAVE_MS);
  }

  const memoBody = memoItem && memoNotice && (
    <MemoBody
      item={memoItem}
      noticeTitle={memoNotice.title.trim() || "제목 없는 공지"}
      now={now}
      onNote={onNote}
      onShowSource={() => {
        writeNote();
        router.push(`/notice/${memoNotice.id}?item=${encodeURIComponent(memoItem.id)}`);
      }}
    />
  );
  const memoActions = memoItem && memoNotice && (
    <MemoActions
      done={memoItem.done}
      onToggleDone={() => void toggleDone(memoNotice.id, memoItem.id)}
      calendar={<CalendarMenu notice={memoNotice} items={[memoItem]} placement="up" className="flex-1" />}
    />
  );

  const hero = (
    <section aria-label="쭉이에게 묻기" className="space-y-4">
      <div className="flex items-center gap-3 lg:flex-col lg:items-start">
        <Mascot size={wide ? 120 : 72} />
        <h1 className="text-[20px] leading-snug font-extrabold break-keep lg:text-[24px]">
          내 일정, 쭉이에게 물어봐 주세요
        </h1>
      </div>
      {!empty && (
        <div>
          <h2 className="mb-2 text-[13px] font-bold text-ink-2">이렇게 물어볼 수 있어요</h2>
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:items-start">
            {suggestions.map((q) => (
              <li key={q}>
                <button
                  type="button"
                  disabled={busy || loading}
                  onClick={() => void send(q)}
                  className={`rounded-full border border-line-2 bg-surface px-3.5 py-2 text-left text-[14px] font-semibold break-keep hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
                >
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );

  return (
    <>
      <TopNav current="ask" />
      <main id="main-content" className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-[1200px] flex-col gap-4 px-4 pt-4 pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-4 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-10 lg:pt-8">
        <aside className={turns.length > 0 ? "hidden shrink-0 lg:block" : "shrink-0"}>{hero}</aside>

        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div
            ref={log}
            role="log"
            aria-label="대화"
            aria-live="polite"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1"
          >
            {loading && <Skeleton className="h-16 w-2/3" />}

            {empty && (
              <div className="grid place-items-center gap-3 py-10 text-center">
                <p className="text-[18px] font-bold">아직 추가한 공지가 없어요</p>
                <p className="text-[15px] text-ink-2">공지를 추가하면 쭉이가 그 안에서 답해 줘요</p>
                <Link
                  href="/new"
                  className={`inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-semibold text-white hover:bg-ink-2 ${focusRing}`}
                >
                  ＋ 새 공지
                </Link>
              </div>
            )}

            {turns.map((turn) =>
              turn.role === "user" ? (
                <UserBubble key={turn.id} text={turn.text} />
              ) : (
                <AssistantBubble key={turn.id} error={turn.failed}>
                  <p>{turn.text}</p>
                  {turn.retry !== undefined && (
                    <button
                      type="button"
                      onClick={() => void send(turn.retry!, turn.id)}
                      disabled={busy}
                      className={`mt-2 h-8 rounded-full border border-line-2 px-3.5 text-[13px] font-semibold hover:bg-canvas disabled:opacity-40 ${focusRing}`}
                    >
                      다시 시도
                    </button>
                  )}
                </AssistantBubble>
              ),
            )}

            {turns.map(
              (turn) =>
                turn.role === "assistant" &&
                turn.itemIds && (
                  <div key={`${turn.id}-extra`} className="space-y-2.5 pl-10">
                    <AnswerCards
                      cards={cardsOf(turn)}
                      now={now}
                      onToggle={(card) => void toggleDone(card.noticeId, card.item.id)}
                      onOpen={(card) => setMemoKey({ noticeId: card.noticeId, itemId: card.item.id })}
                    />
                    <SourceChips chips={sourceChips(notices, { item_ids: turn.itemIds, citations: turn.citations ?? [] })} />
                  </div>
                ),
            )}

            {busy && (
              <AssistantBubble>
                <p role="status" className="text-ink-2">
                  {STAGE_TEXT[stage]}…
                </p>
              </AssistantBubble>
            )}
          </div>

          <div className="shrink-0 space-y-2">
            <ChatInput
              value={draft}
              disabled={empty || loading}
              busy={busy}
              onChange={setDraft}
              onSubmit={() => void send(draft)}
            />
            <p className="text-center text-[12px] break-keep text-muted">
              쭉이는 내가 추가한 공지 안에서만 답해요. 중요한 내용은 출처를 눌러 확인해 주세요.
            </p>
          </div>
        </div>
      </main>
      <BottomTabBar current="ask" />

      {wide && memoNotice && memoItem && (
        <div className="pointer-events-none fixed inset-0 z-30 [&>aside]:pointer-events-auto">
          <MemoPanel onClose={closeMemo} footer={memoActions}>
            {memoBody}
          </MemoPanel>
        </div>
      )}
      {!wide && (
        <BottomSheet open={memoItem !== undefined} onClose={closeMemo} title="할 일 메모" className="h-[70dvh]">
          {memoBody}
          <div className="mt-5">{memoActions}</div>
        </BottomSheet>
      )}
    </>
  );
}
