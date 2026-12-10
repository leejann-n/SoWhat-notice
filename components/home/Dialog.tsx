"use client";

import clsx from "clsx";
import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useModalFocus } from "@/hooks/useModalFocus";

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}

/** 가운데 확인 창. ESC·바깥 클릭으로 닫고, 포커스 규칙은 useModalFocus (열면 첫 버튼, 창 안에서만 Tab, 닫으면 복귀) */
export function Dialog({ title, onClose, children, className }: DialogProps) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  useModalFocus(box, true, onClose);

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div onClick={onClose} className="animate-fade absolute inset-0 bg-ink/40" />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={clsx("animate-fade relative w-full max-w-[400px] rounded-2xl bg-surface p-5 outline-none shadow-[0_6px_30px_rgba(0,0,0,0.15)]", className)}
      >
        <h2 id={titleId} className="text-[18px] font-bold">
          {title}
        </h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
