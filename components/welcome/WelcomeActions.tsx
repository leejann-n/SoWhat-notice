"use client";

import Link from "next/link";
import { buttonStyles } from "@/components/ui/Button";
import { markWelcomeSeen } from "@/lib/client/welcomeSeen";

/** 두 버튼. 링크라서 자바스크립트가 아직 안 돌아도 눌린다. 누르면 소개를 거쳤다고 표시한다 */
export function WelcomeActions() {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Link href="/new?example=b" prefetch={false} onClick={markWelcomeSeen} className={buttonStyles("primary")}>
        예시로 바로 해 보기
      </Link>
      <Link href="/new" prefetch={false} onClick={markWelcomeSeen} className={buttonStyles("line")}>
        내 공지 추가하기
      </Link>
    </div>
  );
}
