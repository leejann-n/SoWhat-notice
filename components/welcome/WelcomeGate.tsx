"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { markWelcomeSeen, shouldSkipWelcome } from "@/lib/client/welcomeSeen";

/**
 * 소개는 처음 온 비로그인 사용자만 본다 (D52). 홈의 리다이렉트는 쿠키만 보고 보내므로,
 * 이미 쓰던 사람(저장된 공지가 있거나 로그인 쿠키가 있는데 sw_seen이 아직 없는 사람)은 여기서 한 번 홈으로 돌려보내고 표시를 남긴다.
 * 화면에는 아무것도 그리지 않는다.
 */
export function WelcomeGate() {
  const router = useRouter();
  useEffect(() => {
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
