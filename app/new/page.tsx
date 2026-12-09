import { NewNotice } from "@/components/notice/NewNotice";

// /new?example=b 는 예시 B가 채워진 입력 화면 (FR-23)
export default async function NewNoticePage({ searchParams }: { searchParams: Promise<{ example?: string }> }) {
  const { example } = await searchParams;
  return <NewNotice initialExample={example === "b"} />;
}
