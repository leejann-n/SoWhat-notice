import clsx from "clsx";
import { Check, Pencil, X } from "lucide-react";
import { Children, type ReactNode } from "react";
import { formatDue } from "@/lib/core/dates";
import { getDday } from "@/lib/core/dday";
import type { Item } from "@/lib/core/types";
import { Stamp } from "./Stamp";
import { focusRing, TYPE_META } from "./styles";
import { TypeLabel } from "./TypeLabel";

export type ItemCardData = Pick<Item, "id" | "type" | "text" | "detail" | "due" | "done" | "needsReview"> &
  Partial<Pick<Item, "origin">>;

interface ItemCardProps {
  item: ItemCardData;
  /** D-day 계산 기준. 테스트와 쇼케이스에서 고정할 수 있다 */
  now?: Date;
  onToggle?: (id: string) => void;
  /** true면 체크박스를 눌러도 바뀌지 않는다(읽기 전용 공유 화면, FR-32). 값은 그대로 보인다 */
  readOnly?: boolean;
  onOpen?: (id: string) => void;
  /**
   * 유형 라벨을 눈에 보이게 할지. 유형별 그룹 제목 아래(결과 화면)에서는 false로 쓴다.
   * false여도 화면 낭독기에는 유형이 글자(sr-only)로 읽힌다
   */
  showTypeLabel?: boolean;
  /** 있으면 ✎ 버튼을 보여 준다 (결과 화면, FR-16) */
  onEdit?: (id: string) => void;
  /** 있으면 ✕ 버튼을 보여 준다 */
  onDelete?: (id: string) => void;
  /** 있으면 "확인 필요"가 버튼이 되어 눌러서 이유를 볼 수 있다 */
  onReview?: (id: string) => void;
  /** "확인 필요" 이유가 펼쳐져 있는지 (aria-expanded) */
  reviewOpen?: boolean;
  /** 카드 아래에 붙는 내용(확인 필요 이유, "근거를 찾지 못했어요" 등) */
  children?: ReactNode;
}

const iconButton = clsx(
  "grid size-8 place-items-center rounded-full text-ink-2 hover:bg-canvas hover:text-ink",
  focusRing,
);

/** 체크박스 | 문장 + 보조 정보 | 도장. 놓치면·금지는 체크박스 대신 유형 라벨 */
export function ItemCard({
  item,
  now = new Date(),
  onToggle,
  readOnly = false,
  onOpen,
  showTypeLabel = true,
  onEdit,
  onDelete,
  onReview,
  reviewOpen = false,
  children,
}: ItemCardProps) {
  const meta = TYPE_META[item.type];
  const checkable = item.type === "deadline" || item.type === "todo";
  const stamp = item.due ? getDday(item.due, now) : null;
  const sub = [item.due && formatDue(item.due), item.detail].filter(Boolean).join(" · ");

  const sentence = (
    <span className={clsx("relative text-[15px] font-semibold break-keep", item.done && "text-muted line-through")}>
      {!showTypeLabel && <span className="sr-only top-0 left-0 m-0">{meta.label} </span>}
      {item.text}
    </span>
  );

  return (
    <article
      // 카드 아무 데나 눌러도 열린다. 체크박스·✎·✕·확인 필요는 data-no-open이라 제외
      onClick={(event) => {
        if (onOpen && !(event.target as HTMLElement).closest("[data-no-open]")) onOpen(item.id);
      }}
      className={clsx(
        "group flex flex-wrap items-start gap-x-3 gap-y-2 rounded-[10px] border border-line border-l-4 bg-surface p-3.5 shadow-[0_3px_10px_rgba(0,0,0,0.04)]",
        onOpen && "cursor-pointer",
        meta.line,
      )}
    >
      {checkable ? (
        <span className="relative mt-0.5 inline-flex shrink-0">
          <input
            type="checkbox"
            checked={item.done}
            onChange={() => !readOnly && onToggle?.(item.id)}
            disabled={readOnly}
            data-no-open
            aria-label={`${item.text} 완료`}
            className={clsx(
              "peer size-6 appearance-none rounded-md border-[1.5px] border-line-2 bg-surface checked:border-ink checked:bg-ink",
              readOnly ? "cursor-default" : "cursor-pointer",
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
          {item.origin === "user" && (
            <span className="rounded-full border border-line-2 px-2 py-0.5 text-[13px] text-ink-2">직접 추가</span>
          )}
          {item.needsReview &&
            (onReview ? (
              <button
                type="button"
                data-no-open
                aria-expanded={reviewOpen}
                onClick={() => onReview(item.id)}
                className={clsx(
                  "rounded-full border border-risk px-2 py-0.5 text-[13px] font-semibold text-risk-t hover:bg-risk-s",
                  focusRing,
                )}
              >
                확인 필요
              </button>
            ) : (
              <span className="rounded-full border border-risk px-2 py-0.5 text-[13px] font-semibold text-risk-t">
                확인 필요
              </span>
            ))}
        </div>
      </div>

      {(stamp || onEdit || onDelete) && (
        <div className="flex shrink-0 items-center gap-1 self-start">
          {stamp && <Stamp kind={stamp.kind} label={stamp.label} time={stamp.time} pop={item.done} />}
          {(onEdit || onDelete) && (
            // 마우스를 올리거나 키보드로 카드 안에 들어오면 보인다. 터치 화면(pointer-coarse)은 늘 보인다
            <div className="-my-1 -mr-1.5 flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
              {onEdit && (
                <button
                  type="button"
                  data-no-open
                  aria-label={`${item.text} 수정`}
                  onClick={() => onEdit(item.id)}
                  className={iconButton}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  data-no-open
                  aria-label={`${item.text} 삭제`}
                  onClick={() => onDelete(item.id)}
                  className={iconButton}
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 내용이 있을 때만: 빈 칸도 줄바꿈 간격(gap-y)만큼 카드를 키운다 */}
      {Children.toArray(children).length > 0 && <div className="basis-full">{children}</div>}
    </article>
  );
}
