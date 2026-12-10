import clsx from "clsx";
import Link from "next/link";
import { focusRing } from "@/components/ui/styles";

export const PRIVACY_PATH = "/privacy";

/** "개인정보처리방침" 링크. 홈 맨 아래와 로그인 모달에 둔다. 모달에서는 입력하던 내용이 남도록 새 탭으로 연다 */
export function PrivacyLink({ newTab = false, className }: { newTab?: boolean; className?: string }) {
  return (
    <Link
      href={PRIVACY_PATH}
      {...(newTab ? { target: "_blank", rel: "noopener" } : {})}
      className={clsx("rounded-sm text-[13px] text-ink-2 underline underline-offset-2 hover:text-ink", focusRing, className)}
    >
      개인정보처리방침
    </Link>
  );
}
