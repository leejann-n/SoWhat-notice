"use client";

import clsx from "clsx";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { focusRing } from "./styles";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const SWIPE_CLOSE_PX = 80;

export interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** 대화 상자에 덧붙일 클래스(예: 바텀 시트 높이) */
  className?: string;
}

/** BottomSheet·SidePanel의 공통 동작: ESC·바깥 클릭으로 닫기, 포커스 가두기와 되돌리기, 스크롤 잠금 */
export function Overlay({
  open,
  onClose,
  title,
  children,
  className,
  variant,
}: OverlayProps & { variant: "bottom" | "side" }) {
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  useEffect(() => void (close.current = onClose));

  const [drag, setDrag] = useState<number | null>(null);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      before?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  function trapTab(event: React.KeyboardEvent) {
    if (event.key !== "Tab" || !dialog.current) return;
    const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!items.length) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialog.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const swipe = {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      startY.current = event.clientY;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (startY.current === null) return;
      setDrag(Math.max(0, event.clientY - startY.current));
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      if (startY.current === null) return;
      const moved = event.clientY - startY.current;
      startY.current = null;
      setDrag(null);
      if (moved >= SWIPE_CLOSE_PX) onClose();
    },
    onPointerCancel() {
      startY.current = null;
      setDrag(null);
    },
  };

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        data-testid="overlay-backdrop"
        onClick={onClose}
        className="animate-fade absolute inset-0 bg-ink/40"
      />
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={trapTab}
        style={variant === "bottom" && drag ? { transform: `translateY(${drag}px)` } : undefined}
        className={clsx(
          "absolute flex flex-col bg-surface shadow-[0_-6px_30px_rgba(0,0,0,0.15)] outline-none",
          variant === "bottom"
            ? "animate-sheet inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl"
            : "animate-panel top-0 right-0 h-full w-[380px] max-w-full border-l border-line",
          drag === null && "transition-transform",
          className,
        )}
      >
        {variant === "bottom" && (
          <div
            data-testid="sheet-handle"
            {...swipe}
            className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center"
          >
            <span aria-hidden="true" className="h-1.5 w-10 rounded-full bg-line-2" />
          </div>
        )}
        <header className={clsx("flex items-center justify-between gap-3 px-5 pb-2", variant === "side" && "pt-5")}>
          <h2 id={titleId} className="text-[18px] font-bold">
            {title}
          </h2>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className={clsx("grid size-9 place-items-center rounded-full hover:bg-canvas", focusRing)}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 pt-2 pb-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
