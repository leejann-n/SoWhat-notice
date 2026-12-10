import { NotFoundView } from "@/components/NotFoundView";

// 없는 주소. 영어 기본 화면 대신 앱 문구로 보여 준다
export default function NotFound() {
  return <NotFoundView title="페이지를 찾지 못했어요" description="주소가 바뀌었거나 없는 페이지예요" />;
}
