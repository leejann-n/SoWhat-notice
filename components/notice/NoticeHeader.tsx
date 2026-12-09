"use client";

import { ArrowLeft, Calendar, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { NO_TITLE } from "@/hooks/useNoticeDraft";

export const TITLE_MAX = 40;

interface NoticeHeaderProps {
  title: string;
  reviewCount: number;
  /** 화면이 넓으면 헤더에 [저장]을 둔다. 좁으면 아래 막대에 둔다 */
  showSave: boolean;
  saving: boolean;
  onTitle: (title: string) => void;
  onReview: () => void;
  onSave: () => void;
  /** 저장 전이면 떠나기 전에 확인한다 */
  onLeave: (event: React.MouseEvent) => void;
}

/** 헤더: ← 홈 · 제목(✎) · 확인 필요 N · 📅 캘린더 · 저장. 공유는 FR-32 전까지 숨긴다 */
export function NoticeHeader({
  title,
  reviewCount,
  showSave,
  saving,
  onTitle,
  onReview,
  onSave,
  onLeave,
}: NoticeHeaderProps) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-4 py-3 sm:px-6">
      <Link
        href="/"
        onClick={onLeave}
        className={`inline-flex h-9 items-center gap-1 rounded-full pr-3 pl-2 text-[14px] font-semibold text-ink-2 hover:bg-canvas ${focusRing}`}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />홈
      </Link>

      <div className="flex min-w-0 flex-1 basis-48 items-center gap-1">
        {editing ? (
          <input
            ref={input}
            aria-label="제목"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(event) => onTitle(event.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === "Escape") {
                event.stopPropagation();
                setEditing(false);
              }
            }}
            className={`h-10 min-w-0 flex-1 rounded-lg border border-line-2 px-3 text-[20px] font-extrabold ${focusRing}`}
          />
        ) : (
          <>
            <h1 className="truncate text-[20px] font-extrabold sm:text-[24px]">{title.trim() || NO_TITLE}</h1>
            <button
              type="button"
              aria-label="제목 수정"
              onClick={() => setEditing(true)}
              className={`grid size-8 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-canvas ${focusRing}`}
            >
              <Pencil aria-hidden="true" className="size-4" />
            </button>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        {reviewCount > 0 && (
          <button
            type="button"
            onClick={onReview}
            className={`h-8 rounded-full border border-risk px-3 text-[13px] font-semibold whitespace-nowrap text-risk hover:bg-risk-s ${focusRing}`}
          >
            확인 필요 <span className="num">{reviewCount}</span>
          </button>
        )}
        <Button size="sm" variant="line" disabled title="곧 만나요">
          <Calendar aria-hidden="true" className="size-3.5" />
          캘린더
        </Button>
        {showSave && (
          <Button size="sm" onClick={onSave} disabled={saving}>
            저장
          </Button>
        )}
      </div>
    </header>
  );
}
