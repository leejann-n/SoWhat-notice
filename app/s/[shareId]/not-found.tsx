import { NotFoundView } from "@/components/NotFoundView";
import { SHARE_MESSAGES } from "@/lib/share/rules";

// 없는 링크·만료·공유 중지는 모두 같은 화면이다(어느 쪽인지 알려 주지 않는다)
export default function SharedGone() {
  return <NotFoundView title={SHARE_MESSAGES.gone} description="링크를 보낸 사람에게 다시 받아 보세요" />;
}
