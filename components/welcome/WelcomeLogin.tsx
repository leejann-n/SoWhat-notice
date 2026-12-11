"use client";

import { useAuth } from "@/components/auth/AuthProvider";
import { focusRing } from "@/components/ui/styles";
import { LOGIN_ASKED_EVENT } from "@/lib/client/welcomeSeen";

/** 다른 기기에서 쓰던 사람용: 기존 로그인 창을 연다. 로그인이 끝나면 WelcomeGate가 홈으로 보낸다 */
export function WelcomeLogin() {
  const { openLogin } = useAuth();
  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new Event(LOGIN_ASKED_EVENT));
        openLogin("다른 기기에서 쓰던 공지를 이어서 보려면 로그인해 주세요");
      }}
      className={`rounded-sm px-2 py-2 text-[13px] text-muted underline underline-offset-2 hover:text-ink-2 ${focusRing}`}
    >
      이미 쓰고 있어요 · 로그인
    </button>
  );
}
