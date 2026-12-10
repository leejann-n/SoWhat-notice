"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 모달(Dialog·BottomSheet·SidePanel) 공통 포커스 규칙:
 * 열면 첫 버튼(없으면 첫 입력 요소, 그것도 없으면 창 자체)에 포커스를 두고,
 * Tab·Shift+Tab은 창 안에서만 돌고(포커스가 창 밖에 있어도 안으로 데려온다),
 * Esc로 닫고, 닫히면 열었던 요소로 포커스를 돌려준다.
 */
export function useModalFocus(ref: RefObject<HTMLElement | null>, active: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => void (close.current = onClose));

  useEffect(() => {
    if (!active) return;
    const box = ref.current;
    if (!box) return;
    const before = document.activeElement as HTMLElement | null;
    const items = () => [...box.querySelectorAll<HTMLElement>(FOCUSABLE)];
    (box.querySelector<HTMLElement>("button:not([disabled])") ?? items()[0] ?? box).focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close.current();
        return;
      }
      if (event.key !== "Tab") return;
      const list = items();
      if (!list.length) {
        event.preventDefault();
        box.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const current = document.activeElement;
      const inside = current instanceof Node && box.contains(current);
      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && (current === first || current === box)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (before && document.contains(before)) before.focus();
    };
  }, [active, ref]);
}
