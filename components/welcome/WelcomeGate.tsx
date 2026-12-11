"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { LOGIN_ASKED_EVENT, isTourVisit, markWelcomeSeen, shouldSkipWelcome } from "@/lib/client/welcomeSeen";

/**
 * 소개는 처음 온 비로그인 사용자만 본다 (D52). 홈의 리다이렉트는 쿠키만 보고 보내므로,
 * 이미 쓰던 사람(저장된 공지가 있거나 로그인 쿠키가 있는데 sw_seen이 아직 없는 사람)은 여기서 한 번 홈으로 돌려보내고 표시를 남긴다.
 * 화면에는 아무것도 그리지 않는다.
 *
 * 다시 보기(`?tour=1`, D56)로 열었으면 이미 쓰던 사람도 홈으로 돌려보내지 않는다. 이때는 이 화면에서
 * [로그인]을 눌러 로그인을 마쳤을 때만 홈으로 보낸다(이미 로그인한 채로 열었다면 그대로 둔다).
 */
export function WelcomeGate() {
  const router = useRouter();
  const { user } = useAuth();
  const loginAsked = useRef(false);
  useEffect(() => {
    const onAsked = () => (loginAsked.current = true);
    window.addEventListener(LOGIN_ASKED_EVENT, onAsked);
    return () => window.removeEventListener(LOGIN_ASKED_EVENT, onAsked);
  }, []);
  // 이 화면에서 로그인이 끝나면(다른 기기에서 쓰던 사람이 [로그인]을 누른 경우) 소개를 거쳤다고 표시하고 홈으로 보낸다
  useEffect(() => {
    if (!user) return;
    if (isTourVisit() && !loginAsked.current) return;
    markWelcomeSeen();
    router.replace("/");
  }, [user, router]);
  useEffect(() => {
    if (isTourVisit()) return;
    let cancelled = false;
    shouldSkipWelcome()
      .then((skip) => {
        if (!skip || cancelled) return;
        markWelcomeSeen();
        router.replace("/");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [router]);
  return null;
}
