// /s/{shareId} — 읽기 전용 공유 화면 (FR-32). 로그인 없이 열린다.
// 서버에서 서비스 키로 공유 id 하나에 해당하는 공지만 읽어 화면에 넘긴다. 없는 링크·만료는 not-found.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SharedNotice } from "@/components/share/SharedNotice";
import { loadSharedNotice } from "@/lib/server/share";
import { getAdminClient } from "@/lib/server/supabaseAdmin";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// 검색에 걸리거나 주소(공유 id)가 다른 사이트에 새어 나가지 않게 한다
export const metadata: Metadata = {
  title: "공유받은 공지 · 그래서 뭐 해?",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SharedPage({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params;
  let lookup;
  try {
    lookup = await loadSharedNotice(getAdminClient(), shareId, new Date());
  } catch {
    return (
      <main id="main-content" className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="space-y-2">
          <p className="text-[18px] font-bold">지금은 불러오지 못했어요</p>
          <p className="text-[15px] text-ink-2">잠시 후 다시 열어 주세요</p>
        </div>
      </main>
    );
  }
  if (lookup.status === "gone") notFound();

  // 주인이 자기 링크를 열었으면 [내 목록에 담기] 대신 내 공지로 보낸다(담으면 공지·캘린더 일정이 두 배가 된다).
  // 로그인 확인이 실패해도 공유 화면은 열린다. 주인이 아닌 사람에게는 공지 id를 넘기지 않는다.
  let ownNoticeId: string | undefined;
  try {
    const { data } = await (await getServerClient()).auth.getUser();
    if (data.user?.id === lookup.ownerId) ownNoticeId = lookup.noticeId;
  } catch {
    ownNoticeId = undefined;
  }
  return <SharedNotice notice={lookup.notice} expiresAt={lookup.expiresAt} ownNoticeId={ownNoticeId} />;
}
