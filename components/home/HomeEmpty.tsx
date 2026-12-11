"use client";

import { useRouter } from "next/navigation";
import { TourLink } from "@/components/TourLink";
import { Button, EmptyState } from "@/components/ui";

/**
 * 빈 상태 (7.4 · FR-23). 예시 B가 채워진 새 공지 화면으로 바로 체험한다.
 * 불러오는 동안(loading)에도 서버 HTML에 이 모습으로 먼저 그려서 제목(h1)이 JS를 기다리지 않고 보이게 한다(D58).
 * 데이터가 오면 같은 요소가 그대로 진짜 빈 상태가 된다(loading 표시만 사라진다). 공지가 있는 사람에게는
 * 불러오는 동안 CSS가 숨긴다(globals.css의 data-home 규칙).
 */
export function HomeEmpty({ loading = false }: { loading?: boolean }) {
  const router = useRouter();
  return (
    <div data-home-shell="empty" data-loading={loading ? "" : undefined}>
      <EmptyState
        as="h1"
        title="긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요"
        description="로그인 없이 바로 써 볼 수 있어요"
        action={
          <div className="flex flex-col items-center gap-3">
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => router.push("/new?example=b")}>예시 공지로 체험하기</Button>
              <Button variant="line" onClick={() => router.push("/new")}>
                ＋ 내 공지 추가하기
              </Button>
            </div>
            <TourLink>처음이라면 · 30초 소개 보기</TourLink>
          </div>
        }
      />
    </div>
  );
}
