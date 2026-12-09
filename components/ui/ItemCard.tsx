import clsx from "clsx";
import { Check } from "lucide-react";
import { weekdayOf } from "@/lib/core/dates";
import { getDday } from "@/lib/core/dday";
import type { Item } from "@/lib/core/types";
import { Stamp } from "./Stamp";
import { focusRing, TYPE_META } from "./styles";
import { TypeLabel } from "./TypeLabel";

export type ItemCardData = Pick<Item, "id" | "type" | "text" | "detail" | "due" | "done" | "needsReview">;

interface ItemCardProps {
  item: ItemCardData;
  /** D-day 계산 기준. 테스트와 쇼케이스에서 고정할 수 있다 */
  now?: Date;
  onToggle?: (id: string) => void;
  onOpen?: (id: string) => void;
  /**
   * 유형 라벨을 눈에 보이게 할지. 유형별 그룹 제목 아래(결과 화면)에서는 false로 쓴다.
   * false여도 화면 낭독기에는 유형이 글자(sr-only)로 읽힌다
   */
  showTypeLabel?: boolean;
}

function dueText(due: NonNullable<Item["due"]>): string {
  const [, month, day] = due.date.split("-").map(Number);
  return `${month}/${day}(${weekdayOf(due.date)})${due.time ? ` ${due.time}` : ""}`;
}

/** 체크박스 | 문장 + 보조 정보 | 도장. 놓치면·금지는 체크박스 대신 유형 라벨 */
export function ItemCard({ item, now = new Date(), onToggle, onOpen, showTypeLabel = true }: ItemCardProps) {
  const meta = TYPE_META[item.type];
  const checkable = item.type === "deadline" || item.type === "todo";
  const stamp = item.due ? getDday(item.due, now) : null;
  const sub = [item.due && dueText(item.due), item.detail].filter(Boolean).join(" · ");

  const sentence = (
    <span className={clsx("text-[15px] font-semibold break-keep", item.done && "text-muted line-through")}>
      {!showTypeLabel && <span className="sr-only">{meta.label} </span>}
      {item.text}
    </span>
  );

  return (
    <article
      className={clsx(
        "flex items-start gap-3 rounded-[10px] border border-line border-l-4 bg-surface p-3.5 shadow-[0_3px_10px_rgba(0,0,0,0.04)]",
        meta.line,
      )}
    >
      {checkable ? (
        <span className="relative mt-0.5 inline-flex shrink-0">
          <input
            type="checkbox"
            checked={item.done}
            onChange={() => onToggle?.(item.id)}
            aria-label={`${item.text} 완료`}
            className={clsx(
              "peer size-6 cursor-pointer appearance-none rounded-md border-[1.5px] border-line-2 bg-surface checked:border-ink checked:bg-ink",
              focusRing,
            )}
          />
          <Check
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-auto size-4 text-lime opacity-0 peer-checked:opacity-100"
          />
        </span>
      ) : (
        showTypeLabel && <TypeLabel type={item.type} className="mt-0.5" />
      )}

      <div className="min-w-0 flex-1">
        {onOpen ? (
          <button
            type="button"
            onClick={() => onOpen(item.id)}
            className={clsx("block rounded-sm text-left", focusRing)}
          >
            {sentence}
          </button>
        ) : (
          <p>{sentence}</p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {checkable && showTypeLabel && <TypeLabel type={item.type} />}
          {sub && <p className="text-[13px] break-keep text-ink-2">{sub}</p>}
          {item.needsReview && (
            <span className="rounded-full border border-risk px-2 py-0.5 text-[13px] font-semibold text-risk">
              확인 필요
            </span>
          )}
        </div>
      </div>

      {stamp && <Stamp kind={stamp.kind} label={stamp.label} time={stamp.time} pop={item.done} />}
    </article>
  );
}
