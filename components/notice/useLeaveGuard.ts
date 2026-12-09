"use client";

import { useEffect } from "react";

/**
 * 저장 전 공지에서 나갈 때 확인한다 (FR-17).
 * - 탭 닫기·새로고침: 브라우저 기본 확인 창
 * - 뒤로 가기: 한 칸을 미리 쌓아 두고, 뒤로 가면 확인 창을 띄운다
 */
export function useLeaveGuard(active: boolean, message: string) {
  useEffect(() => {
    if (!active) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    if (!(history.state as { sowhatGuard?: boolean } | null)?.sowhatGuard) {
      history.pushState({ sowhatGuard: true }, "", location.href);
    }
    const onPopState = () => {
      if (window.confirm(message)) {
        window.removeEventListener("popstate", onPopState);
        window.removeEventListener("beforeunload", onBeforeUnload);
        history.back();
      } else {
        history.pushState({ sowhatGuard: true }, "", location.href);
      }
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("popstate", onPopState);
    };
  }, [active, message]);
}
