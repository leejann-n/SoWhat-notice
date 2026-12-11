import { Marker } from "@/components/ui";

/**
 * 소개 화면 로고 (D54): 윗줄 크게 "SoWhat?"(What?에 라임 형광펜), 아랫줄 작게 회색 "그래서 뭐 해?".
 * 제목이 아니라서 role="img" 하나의 라벨로 읽히고, 안의 글자는 따로 읽지 않는다. 앱 안 헤더의 한글 워드마크와는 별개다.
 */
export function WelcomeLogo() {
  return (
    <div role="img" aria-label="SoWhat? 그래서 뭐 해?" className="flex w-fit flex-col items-center gap-1.5">
      <span aria-hidden="true" className="text-[32px] leading-none font-extrabold tracking-tight">
        So<Marker animate={false}>What?</Marker>
      </span>
      <span aria-hidden="true" className="text-[13px] font-semibold text-muted">
        그래서 뭐 해?
      </span>
    </div>
  );
}
