"use client";

import { useParams } from "next/navigation";
import { NoticeResult } from "@/components/notice/NoticeResult";

export default function NoticePage() {
  const { id } = useParams<{ id: string }>();
  return <NoticeResult id={id} />;
}
