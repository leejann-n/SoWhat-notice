// 테스트용 데이터
import type { Notice } from "@/lib/core/types";

export function makeNotice(id: string, overrides: Partial<Notice> = {}): Notice {
  return {
    id,
    title: `공지 ${id}`,
    rawText: "12/10(목) 19:00까지 과제를 제출하세요. 지각 제출은 감점입니다.",
    noticeDate: "2026-12-09",
    createdAt: "2026-12-09T01:00:00.000Z",
    updatedAt: "2026-12-09T01:00:00.000Z",
    source: "text",
    items: [
      {
        id: `${id}-1`,
        type: "deadline",
        text: "과제 제출",
        detail: "온라인",
        due: { date: "2026-12-10", time: "19:00", raw: "12/10(목) 19:00" },
        evidence: { quote: "과제를 제출하세요", start: 21, end: 30 },
        needsReview: true,
        reviewReasons: ["low_confidence"],
        origin: "ai",
        done: false,
        calendarEventId: "evt-1",
        memo: {
          links: [{ url: "https://example.com", label: "제출처" }],
          facts: [{ label: "일시", value: "12/10(목) 19:00" }],
          note: "내 메모",
        },
      },
      {
        id: `${id}-2`,
        type: "risk",
        text: "지각 제출은 감점",
        evidence: null,
        needsReview: false,
        reviewReasons: [],
        origin: "user",
        done: false,
        memo: { links: [], facts: [] },
      },
    ],
    ...overrides,
  };
}
