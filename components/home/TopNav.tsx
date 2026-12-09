"use client";

import clsx from "clsx";
import { Home, MessageCircle, Plus, Settings, SquarePen } from "lucide-react";
import Link from "next/link";
import { Marker } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";

const SOON = "준비 중이에요";

/** 아직 만들지 않은 탭(설정)은 누를 수 없고 "준비 중"으로 보인다 */
function SoonTab({ label, icon: Icon, bar = false }: { label: string; icon: typeof Home; bar?: boolean }) {
  return (
    <button
      type="button"
      disabled
      title={SOON}
      className={clsx(
        "inline-flex items-center gap-1.5 text-ink-2 opacity-60 disabled:cursor-not-allowed",
        bar ? "flex-1 flex-col py-2 text-[12px]" : "h-9 rounded-full px-3 text-[14px] font-semibold",
      )}
    >
      <Icon aria-hidden="true" className={bar ? "size-5" : "size-4"} />
      <span>{label}</span>
      <span className={clsx("text-[11px] font-normal text-muted", !bar && "ml-0.5")}>준비 중</span>
    </button>
  );
}

export type NavTab = "home" | "ask";

const tabLink = (active: boolean, bar: boolean) =>
  clsx(
    bar
      ? clsx("flex flex-1 flex-col items-center gap-0.5 py-2 text-[12px] font-bold", active ? "text-ink" : "text-ink-2")
      : clsx(
          "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold",
          active ? "bg-canvas font-bold text-ink" : "text-ink-2 hover:bg-canvas",
        ),
    focusRing,
  );

/** 상단: 로고 · 탭 [홈 · 쭉이에게 묻기 · 설정] · [＋ 던지기]. 로그인 버튼은 STEP 10에서 */
export function TopNav({ current = "home" }: { current?: NavTab }) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center gap-4 px-4 sm:px-6">
        <Link
          href="/"
          aria-label="그래서 뭐 해? 홈"
          className={clsx("rounded-sm text-[20px] font-extrabold tracking-tight", focusRing)}
        >
          그래서 <Marker animate={false}>뭐 해?</Marker>
        </Link>

        <nav aria-label="주요 메뉴" className="ml-2 hidden items-center gap-1 sm:flex">
          <Link href="/" aria-current={current === "home" ? "page" : undefined} className={tabLink(current === "home", false)}>
            홈
          </Link>
          <Link href="/ask" aria-current={current === "ask" ? "page" : undefined} className={tabLink(current === "ask", false)}>
            <MessageCircle aria-hidden="true" className="size-4" />
            쭉이에게 묻기
          </Link>
          <SoonTab label="설정" icon={Settings} />
        </nav>

        <Link
          href="/new"
          className={clsx(
            "ml-auto hidden h-10 items-center gap-1.5 rounded-full bg-ink px-5 text-[15px] font-semibold text-white hover:bg-ink-2 sm:inline-flex",
            focusRing,
          )}
        >
          <Plus aria-hidden="true" className="size-4" />
          던지기
        </Link>
      </div>
    </header>
  );
}

/** 모바일 하단 탭바 [홈 · 던지기 · 묻기 · 설정] */
export function BottomTabBar({ current = "home" }: { current?: NavTab }) {
  return (
    <nav
      aria-label="하단 메뉴"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <Link href="/" aria-current={current === "home" ? "page" : undefined} className={tabLink(current === "home", true)}>
        <Home aria-hidden="true" className="size-5" />홈
      </Link>
      <Link
        href="/new"
        className={clsx("flex flex-1 flex-col items-center gap-0.5 py-2 text-[12px] font-bold text-ink", focusRing)}
      >
        <SquarePen aria-hidden="true" className="size-5" />
        던지기
      </Link>
      <Link href="/ask" aria-current={current === "ask" ? "page" : undefined} className={tabLink(current === "ask", true)}>
        <MessageCircle aria-hidden="true" className="size-5" />
        묻기
      </Link>
      <SoonTab label="설정" icon={Settings} bar />
    </nav>
  );
}
