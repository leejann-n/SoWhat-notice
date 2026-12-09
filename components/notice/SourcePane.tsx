"use client";

import clsx from "clsx";
import { useMemo, type KeyboardEvent } from "react";
import { Marker } from "@/components/ui";
import { formatMonthDay } from "@/lib/core/dates";
import { buildSegments } from "@/lib/core/highlight";
import type { Item, Notice } from "@/lib/core/types";

/** 유형색 밑줄(FR-15: 유형 색 배경 + 2px 밑줄) */
const UNDERLINE: Record<Item["type"], string> = {
  deadline: "var(--color-deadline)",
  todo: "var(--color-todo)",
  risk: "var(--color-risk)",
  dont: "var(--color-dont)",
};

interface SourcePaneProps {
  notice: Pick<Notice, "rawText" | "noticeDate" | "source">;
  items: Item[];
  /** 지금 강조 중인 항목 id (1.5초) */
  flashIds: ReadonlySet<string>;
  /** 하이라이트를 눌렀을 때. ids는 그 자리를 근거로 쓰는 항목들 */
  onSelect: (ids: string[]) => void;
}

/** 줄노트 원문. 근거 구간을 유형색 형광펜으로 칠한다 (FR-15) */
export function SourcePane({ notice, items, flashIds, onSelect }: SourcePaneProps) {
  const segments = useMemo(() => buildSegments(notice.rawText, items), [notice.rawText, items]);
  const typeOf = useMemo(() => new Map(items.map((i) => [i.id, i.type])), [items]);

  const onKey = (ids: string[]) => (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(ids);
    }
  };

  return (
    <section aria-labelledby="source-title" className="space-y-3">
      <h2 id="source-title" className="text-[18px] font-bold">
        원문 · {formatMonthDay(notice.noticeDate)} 기준
      </h2>
      {notice.source === "image" && (
        <p className="rounded-lg bg-lime-s px-3 py-2 text-[13px] text-ink-2">이미지에서 읽은 글자예요</p>
      )}
      <div
        data-testid="source-text"
        className="ruled rounded-[10px] border border-line bg-surface py-1 pr-4 pl-4 text-[15px] break-words whitespace-pre-wrap shadow-[0_3px_10px_rgba(0,0,0,0.04)]"
      >
        {segments.map((segment) => {
          const text = notice.rawText.slice(segment.start, segment.end);
          if (!segment.colorId) return <span key={segment.start}>{text}</span>;
          const flashing = segment.ids.some((id) => flashIds.has(id));
          return (
            <Marker
              key={segment.start}
              type={typeOf.get(segment.colorId)}
              animate={false}
              role="button"
              tabIndex={0}
              data-evidence={segment.ids.join(" ")}
              data-flash={flashing || undefined}
              style={{ textDecorationColor: UNDERLINE[typeOf.get(segment.colorId) ?? "todo"] }}
              onClick={() => onSelect(segment.ids)}
              onKeyDown={onKey(segment.ids)}
              className={clsx(
                "cursor-pointer rounded-sm underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                flashing && "outline-2 outline-offset-1 outline-ink",
              )}
            >
              {text}
            </Marker>
          );
        })}
      </div>
    </section>
  );
}
