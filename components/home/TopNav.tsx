"use client";

import clsx from "clsx";
import { Home, MessageCircle, Plus, Settings, SquarePen } from "lucide-react";
import Link from "next/link";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { Marker } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";

export type NavTab = "home" | "ask" | "settings";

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

/** 상단: 로고 · 탭 [홈 · 쭉이에게 묻기 · 설정] · [＋ 새 공지]. 오른쪽 끝에 로그인/계정 메뉴 */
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
          <Link
            href="/settings"
            aria-current={current === "settings" ? "page" : undefined}
            className={tabLink(current === "settings", false)}
          >
            <Settings aria-hidden="true" className="size-4" />
            설정
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/new"
            className={clsx(
              "hidden h-10 items-center gap-1.5 rounded-full bg-ink px-5 text-[15px] font-semibold text-white hover:bg-ink-2 sm:inline-flex",
              focusRing,
            )}
          >
            <Plus aria-hidden="true" className="size-4" />
            새 공지
          </Link>
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}

/** 모바일 하단 탭바 [홈 · 새 공지 · 묻기 · 설정] */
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
        새 공지
      </Link>
      <Link href="/ask" aria-current={current === "ask" ? "page" : undefined} className={tabLink(current === "ask", true)}>
        <MessageCircle aria-hidden="true" className="size-5" />
        묻기
      </Link>
      <Link
        href="/settings"
        aria-current={current === "settings" ? "page" : undefined}
        className={tabLink(current === "settings", true)}
      >
        <Settings aria-hidden="true" className="size-5" />
        설정
      </Link>
    </nav>
  );
}
