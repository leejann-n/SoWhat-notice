"use client";

import clsx from "clsx";
import { Calendar, CalendarPlus, ExternalLink } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import {
  buildIcs,
  googleCalendarUrl,
  isCalendarable,
  toCalendarEvent,
  type CalendarNotice,
} from "@/lib/calendar";
import { downloadText } from "@/lib/client/download";
import type { Item } from "@/lib/core/types";

interface CalendarMenuProps {
  notice: CalendarNotice;
  /** 메뉴에 올릴 마감. 날짜 없는 항목은 걸러진다 */
  items: Item[];
  placement?: "down" | "up";
  className?: string;
}

const actionClass = clsx(
  "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-[14px] font-semibold text-ink hover:bg-canvas",
  focusRing,
);

/** [📅 캘린더] 메뉴 (FR-29): 애플·삼성(.ics) · 구글. 로그인 없이 마감 하나씩 넣는다 */
export function CalendarMenu({ notice, items, placement = "down", className }: CalendarMenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const deadlines = items.filter(isCalendarable);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (deadlines.length === 0) {
    return (
      <Button size="sm" variant="line" disabled title="날짜가 있는 마감만 넣을 수 있어요" className={className}>
        <Calendar aria-hidden="true" className="size-3.5" />
        캘린더
      </Button>
    );
  }

  return (
    <div ref={root} className={clsx("relative", className)}>
      <Button
        ref={trigger}
        size="sm"
        variant="line"
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className="w-full"
      >
        <Calendar aria-hidden="true" className="size-3.5" />
        캘린더
      </Button>
      {open && (
        <div
          id={menuId}
          role="group"
          aria-label="캘린더에 추가"
          className={clsx(
            "absolute right-0 z-30 max-h-[60dvh] w-72 max-w-[calc(100vw-2rem)] space-y-2 overflow-y-auto rounded-[10px] border border-line bg-surface p-2 shadow-[0_6px_24px_rgba(0,0,0,0.12)]",
            placement === "up" ? "bottom-full mb-2" : "top-full mt-2",
          )}
        >
          {deadlines.map((item) => {
            const event = toCalendarEvent(item, notice);
            return (
              <div key={item.id} className="space-y-0.5">
                {deadlines.length > 1 && (
                  <p className="px-3 pt-1 text-[13px] font-bold break-keep text-ink-2">{item.text}</p>
                )}
                <button
                  type="button"
                  className={actionClass}
                  onClick={() => {
                    downloadText(`sowhat-${item.id}.ics`, buildIcs([event], new Date()), "text/calendar");
                    setOpen(false);
                  }}
                >
                  <CalendarPlus aria-hidden="true" className="size-4 shrink-0" />
                  애플·삼성 캘린더 (.ics)
                </button>
                <a
                  href={googleCalendarUrl(event)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={actionClass}
                  onClick={() => setOpen(false)}
                >
                  <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
                  구글 캘린더
                </a>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
