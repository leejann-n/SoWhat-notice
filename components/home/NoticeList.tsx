"use client";

import clsx from "clsx";
import { MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, NoteCard } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { todayInSeoul } from "@/lib/core/dates";
import { isActionable } from "@/lib/core/home";
import type { Notice } from "@/lib/core/types";
import { Dialog } from "./Dialog";

const SOURCE_LABEL: Record<Notice["source"], string> = {
  text: "✍️ 텍스트",
  image: "🖼️ 이미지",
  pdf: "📄 PDF",
  docx: "📄 Word",
};

function metaOf(notice: Notice): string {
  const [, month, day] = todayInSeoul(new Date(notice.createdAt)).split("-").map(Number);
  return `${month}/${day} · 항목 ${notice.items.length} · ${SOURCE_LABEL[notice.source]}`;
}

interface NoticeListProps {
  notices: Notice[];
  onDelete: (notice: Notice) => void;
}

/** 던진 공지 N (7.1-6 · FR-22): 메모지 카드, 메뉴 [삭제] → 확인 */
export function NoticeList({ notices, onDelete }: NoticeListProps) {
  const router = useRouter();
  const [menuId, setMenuId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Notice | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // 메뉴 바깥을 누르거나 ESC를 누르면 닫는다
  useEffect(() => {
    if (!menuId) return;
    const onPointer = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuId(null);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenuId(null);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuId]);

  return (
    <section aria-labelledby="notices-heading" className="space-y-4">
      <h2 id="notices-heading" className="text-[18px] font-bold">
        던진 공지 <span className="num">{notices.length}</span>
      </h2>
      <ul className="space-y-4">
        {notices.map((notice, index) => {
          const checkable = notice.items.filter(isActionable);
          return (
            <li key={notice.id} data-notice-id={notice.id} className="relative">
              <NoteCard
                title={notice.title.trim() || "제목 없는 공지"}
                done={checkable.filter((i) => i.done).length}
                total={checkable.length}
                meta={metaOf(notice)}
                tilt={index % 2 === 0 ? 1 : -1}
                onOpen={() => router.push(`/notice/${notice.id}`)}
              />
              <div ref={menuId === notice.id ? menuRef : undefined} className="absolute top-2 right-2">
                <button
                  type="button"
                  aria-label={`${notice.title} 메뉴`}
                  aria-haspopup="menu"
                  aria-expanded={menuId === notice.id}
                  onClick={() => setMenuId(menuId === notice.id ? null : notice.id)}
                  className={clsx("grid size-8 place-items-center rounded-full text-ink-2 hover:bg-canvas", focusRing)}
                >
                  <MoreHorizontal aria-hidden="true" className="size-5" />
                </button>
                {menuId === notice.id && (
                  <div
                    role="menu"
                    className="absolute top-9 right-0 z-10 min-w-28 rounded-lg border border-line bg-surface p-1 shadow-[0_6px_20px_rgba(0,0,0,0.12)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      autoFocus
                      onClick={() => {
                        setMenuId(null);
                        setConfirming(notice);
                      }}
                      className={clsx("block w-full rounded-md px-3 py-2 text-left text-[15px] text-deadline-t hover:bg-canvas", focusRing)}
                    >
                      삭제
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {confirming && (
        <Dialog title="공지를 삭제할까요?" onClose={() => setConfirming(null)}>
          <p className="mt-2 text-[15px] break-keep text-ink-2">
            이 공지와 할 일 {confirming.items.length}개를 삭제할까요?
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="line" onClick={() => setConfirming(null)}>
              취소
            </Button>
            <Button
              onClick={() => {
                onDelete(confirming);
                setConfirming(null);
              }}
            >
              삭제
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
