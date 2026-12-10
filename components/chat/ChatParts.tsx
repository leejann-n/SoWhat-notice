"use client";

import clsx from "clsx";
import { Quote, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { ItemCard } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { QUESTION_MAX } from "@/lib/chat/protocol";
import type { SourceChip } from "@/lib/core/chat";
import type { Item } from "@/lib/core/types";

/** 쭉이 말풍선 옆 아바타: 라임 동그라미에 "쭉" */
export function Avatar() {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-lime text-[13px] font-extrabold text-ink"
    >
      쭉
    </span>
  );
}

export function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[15px] break-keep whitespace-pre-wrap text-white">
        <span className="sr-only">내 질문: </span>
        {text}
      </p>
    </div>
  );
}

/** 쭉이 말풍선(흰 카드). 아래에 카드·출처 칩이 붙는다 */
export function AssistantBubble({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <div className="flex items-start gap-2">
      <Avatar />
      <div className="min-w-0 max-w-[92%] flex-1 space-y-3">
        <div
          className={clsx(
            "inline-block max-w-full rounded-2xl rounded-tl-md border bg-surface px-4 py-2.5 text-[15px] break-keep",
            error ? "border-deadline" : "border-line",
          )}
        >
          <span className="sr-only">쭉이 답: </span>
          {children}
        </div>
      </div>
    </div>
  );
}

export interface AnswerCard {
  noticeId: string;
  noticeTitle: string;
  item: Item;
}

/** 답 아래 카드. 문장·날짜는 AI가 아니라 저장된 데이터로 그린다 (FR-37) */
export function AnswerCards({
  cards,
  now,
  onToggle,
  onOpen,
}: {
  cards: AnswerCard[];
  now: Date;
  onToggle: (card: AnswerCard) => void;
  onOpen: (card: AnswerCard) => void;
}) {
  if (cards.length === 0) return null;
  return (
    <ul aria-label="관련 할 일" className="space-y-2">
      {cards.map((card) => (
        <li key={card.item.id} data-item-id={card.item.id}>
          <ItemCard
            item={card.item}
            now={now}
            onToggle={() => onToggle(card)}
            onOpen={() => onOpen(card)}
          >
            <p className="basis-full pl-8 text-[13px] text-muted">출처 · {card.noticeTitle.trim() || "제목 없는 공지"}</p>
          </ItemCard>
        </li>
      ))}
    </ul>
  );
}

export function SourceChips({ chips }: { chips: SourceChip[] }) {
  if (chips.length === 0) return null;
  return (
    <ul aria-label="출처" className="flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <li key={chip.key} className="min-w-0">
          <Link
            href={chip.href}
            title={chip.title}
            className={clsx(
              "inline-flex h-8 max-w-[16rem] items-center gap-1 rounded-full border border-line-2 bg-surface px-3 text-[13px] font-semibold text-ink-2 hover:bg-canvas",
              focusRing,
            )}
          >
            {!chip.label.startsWith("❝") && <Quote aria-hidden="true" className="size-3 shrink-0" />}
            <span className="truncate">{chip.label}</span>
            <span className="sr-only"> · {chip.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 입력창: Enter 전송, Shift+Enter 줄바꿈. 한글 입력 중(조합)의 Enter는 전송하지 않는다 */
export function ChatInput({
  value,
  disabled,
  busy,
  onChange,
  onSubmit,
}: {
  value: string;
  disabled: boolean;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  const canSend = !disabled && !busy && value.trim().length > 0;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSubmit();
      }}
      className="flex items-end gap-2 rounded-[10px] border border-field bg-surface p-2"
    >
      <textarea
        ref={area}
        aria-label="쭉이에게 질문"
        rows={1}
        value={value}
        maxLength={QUESTION_MAX}
        disabled={disabled}
        placeholder="쭉이에게 물어봐 주세요 · 예) 다음 주 화요일에 뭐 있어?"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (canSend) onSubmit();
          }
        }}
        className="max-h-[120px] min-h-9 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] placeholder:text-muted focus:outline-none disabled:cursor-not-allowed"
      />
      {value.length >= QUESTION_MAX - 40 && (
        <span className="num self-center text-[12px] text-muted">
          {value.length}/{QUESTION_MAX}
        </span>
      )}
      <button
        type="submit"
        aria-label="보내기"
        disabled={!canSend}
        className={clsx(
          "grid size-9 shrink-0 place-items-center rounded-full bg-ink text-white hover:bg-ink-2 disabled:cursor-not-allowed disabled:opacity-40",
          focusRing,
        )}
      >
        <SendHorizontal aria-hidden="true" className="size-4" />
      </button>
    </form>
  );
}
