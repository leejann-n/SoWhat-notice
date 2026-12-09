import type { Item, Notice } from "@/lib/core/types";

export function makeItem(partial: Partial<Item> & Pick<Item, "id" | "type" | "text">): Item {
  return {
    evidence: null,
    needsReview: false,
    reviewReasons: [],
    origin: "ai",
    done: false,
    memo: { links: [], facts: [] },
    ...partial,
  };
}

export const NOTICE: Pick<Notice, "id" | "title" | "items"> = {
  id: "n1",
  title: "프로젝트 문서 제출 안내",
  items: [
    makeItem({
      id: "d1",
      type: "deadline",
      text: "PRD 문서 제출",
      due: { date: "2026-12-09", time: "12:30", raw: "12월 9일 오후 12:30" },
    }),
    makeItem({ id: "t1", type: "todo", text: "제목을 [이름] 프로젝트 문서 제출 형식으로 쓰기" }),
    makeItem({ id: "t2", type: "todo", text: "PDF로 제출하기", done: true }),
    makeItem({ id: "r1", type: "risk", text: "늦으면 이후 과정 참여가 어려워요" }),
    makeItem({ id: "x1", type: "dont", text: "제출 이후 개발 시작하지 않기" }),
  ],
};
