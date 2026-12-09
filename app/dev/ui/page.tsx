// 공통 UI 쇼케이스. 개발 환경(NODE_ENV=development)에서만 열리고 그 밖에서는 404다 (D31)
import { notFound } from "next/navigation";
import { Showcase } from "./Showcase";

export default function UiShowcasePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Showcase />;
}
