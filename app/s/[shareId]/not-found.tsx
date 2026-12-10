import Link from "next/link";
import { focusRing } from "@/components/ui/styles";
import { SHARE_MESSAGES } from "@/lib/share/rules";

// 없는 링크·만료·공유 중지는 모두 같은 화면이다(어느 쪽인지 알려 주지 않는다)
export default function SharedGone() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="space-y-3">
        <p className="text-[18px] font-bold">{SHARE_MESSAGES.gone}</p>
        <p className="text-[15px] text-ink-2">링크를 보낸 사람에게 다시 받아 보세요</p>
        <Link
          href="/"
          className={`inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-semibold text-white hover:bg-ink-2 ${focusRing}`}
        >
          홈으로
        </Link>
      </div>
    </main>
  );
}
