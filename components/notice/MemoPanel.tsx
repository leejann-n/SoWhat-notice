"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { focusRing } from "@/components/ui/styles";

interface MemoPanelProps {
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * 데스크톱 메모 패널 (D36). 카드 열 위에 380px로 겹친다.
 * 모달이 아니라서 왼쪽 원문 하이라이트와 메모를 나란히 보고, 다른 카드를 눌러 바꿀 수 있다.
 */
export function MemoPanel({ onClose, children, footer }: MemoPanelProps) {
  const close = useRef(onClose);
  useEffect(() => void (close.current = onClose));
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <aside
      aria-label="할 일 메모"
      className="animate-panel absolute inset-y-0 right-0 z-20 flex w-[380px] max-w-full flex-col border-l border-line bg-surface shadow-[-6px_0_24px_rgba(0,0,0,0.08)]"
    >
      <header className="flex items-center justify-between px-5 pt-5 pb-2">
        <h2 className="text-[18px] font-bold">할 일 메모</h2>
        <button
          type="button"
          aria-label="메모 닫기"
          onClick={onClose}
          className={`grid size-9 place-items-center rounded-full hover:bg-canvas ${focusRing}`}
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>
      <div className="flex-1 overflow-y-auto px-5 pt-2 pb-4">{children}</div>
      <footer className="border-t border-line px-5 py-3">{footer}</footer>
    </aside>
  );
}
