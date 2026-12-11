import clsx from "clsx";
import Link from "next/link";
import { focusRing } from "@/components/ui/styles";

/** 소개 화면 다시 보기 주소 (D56). `tour=1`이면 WelcomeGate가 홈으로 돌려보내지 않는다 */
export const TOUR_PATH = "/welcome?tour=1";

/** 소개 화면 링크. 홈 빈 상태("처음이라면 · 30초 소개 보기")와 홈·설정 바닥글("서비스 소개")에 쓴다 */
export function TourLink({ children = "서비스 소개", className }: { children?: string; className?: string }) {
  return (
    <Link
      href={TOUR_PATH}
      prefetch={false}
      className={clsx("rounded-sm text-[13px] text-ink-2 underline underline-offset-2 hover:text-ink", focusRing, className)}
    >
      {children}
    </Link>
  );
}
