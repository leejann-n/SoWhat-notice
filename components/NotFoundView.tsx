import Link from "next/link";
import { Mascot } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";

/** 404 공통 화면: 앱 전체 404와 없는 공유 링크가 같은 모습·같은 말투를 쓴다 */
export function NotFoundView({ title, description }: { title: string; description: string }) {
  return (
    <main id="main-content" tabIndex={-1} className="grid min-h-dvh place-items-center p-6 text-center outline-none">
      <div className="flex flex-col items-center gap-3">
        <Mascot size={140} title="쭉이" />
        <h1 className="text-[18px] font-bold break-keep">{title}</h1>
        <p className="text-[15px] break-keep text-ink-2">{description}</p>
        <Link
          href="/"
          className={`mt-2 inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-semibold text-white hover:bg-ink-2 ${focusRing}`}
        >
          홈으로
        </Link>
      </div>
    </main>
  );
}
