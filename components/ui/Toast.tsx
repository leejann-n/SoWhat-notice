"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { focusRing } from "./styles";

interface ToastProps {
  message: string;
  /** 있으면 [되돌리기] 버튼을 보여 준다 */
  onAction?: () => void;
  actionLabel?: string;
  onClose: () => void;
  /** 사라지기까지(ms). 기본 5초 */
  duration?: number;
}

/** 메시지 + [되돌리기]. 마우스를 올리거나 포커스가 안에 있으면 사라지지 않는다 */
export function Toast({ message, onAction, actionLabel = "되돌리기", onClose, duration = 5000 }: ToastProps) {
  const [hold, setHold] = useState(false);
  const close = useRef(onClose);
  useEffect(() => void (close.current = onClose));

  useEffect(() => {
    if (hold) return;
    const timer = setTimeout(() => close.current(), duration);
    return () => clearTimeout(timer);
  }, [hold, duration, message]);

  return (
    <div
      role="status"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHold(false);
      }}
      className="animate-toast flex w-full max-w-[420px] items-center gap-3 rounded-full bg-ink py-2 pr-2 pl-5 text-[15px] text-white shadow-[0_6px_20px_rgba(0,0,0,0.18)]"
    >
      <span className="flex-1">{message}</span>
      {onAction && (
        <button
          type="button"
          onClick={() => {
            onAction();
            onClose();
          }}
          className={`h-8 rounded-full px-3 text-[14px] font-bold text-lime hover:bg-white/10 ${focusRing.replace("outline-ink", "outline-lime")}`}
        >
          {actionLabel}
        </button>
      )}
      <button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className={`grid size-8 place-items-center rounded-full hover:bg-white/10 ${focusRing.replace("outline-ink", "outline-lime")}`}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
