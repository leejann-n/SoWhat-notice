"use client";

import { focusRing } from "@/components/ui/styles";

/** 키보드 사용자가 헤더·탭바를 지나지 않고 본문으로 바로 가는 링크. 평소에는 숨어 있다가 Tab으로 포커스가 오면 보인다 */
export function SkipLink() {
  return (
    <nav aria-label="바로 가기">
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          const main =
            document.getElementById("main-content") ??
            document.querySelector<HTMLElement>("main");
          if (!main) return;
          main.tabIndex = -1;
          main.style.outline = "none";
          main.focus();
          main.scrollIntoView?.({ block: "start" });
        }}
        className={`sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-[14px] focus:font-semibold focus:text-white ${focusRing}`}
      >
        본문으로 건너뛰기
      </a>
    </nav>
  );
}
