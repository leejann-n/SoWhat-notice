"use client";

// 헤더 오른쪽: 비로그인 [로그인] / 로그인 이니셜 아바타 + 메뉴(설정, 로그아웃) (FR-25)
import clsx from "clsx";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { initialOf } from "@/lib/auth/login";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { useAuth } from "./AuthProvider";

const itemClass = clsx(
  "flex h-10 w-full items-center rounded-lg px-3 text-left text-[14px] font-semibold text-ink hover:bg-canvas",
  focusRing,
);

export function AccountMenu() {
  const { user, openLogin, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (!user) {
    if (!isSupabaseConfigured()) return null; // 로그인 설정이 없으면 게스트 모드만 보인다
    return (
      <Button size="sm" variant="line" onClick={() => openLogin()}>
        로그인
      </Button>
    );
  }

  const meta = user.user_metadata as { name?: string; full_name?: string } | undefined;
  const name = meta?.name ?? meta?.full_name;
  const initial = initialOf({ name, email: user.email });

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label="내 계정 메뉴"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          "grid size-9 place-items-center rounded-full bg-ink text-[14px] font-bold text-white hover:bg-ink-2",
          focusRing,
        )}
      >
        {initial}
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute top-full right-0 z-30 mt-2 w-48 rounded-xl border border-line bg-surface p-1.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)]"
        >
          <p className="truncate px-3 py-1.5 text-[12px] text-muted">{user.email}</p>
          <Link role="menuitem" href="/settings" onClick={() => setOpen(false)} className={itemClass}>
            설정
          </Link>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
          >
            로그아웃
          </button>
        </div>
      )}
    </div>
  );
}
