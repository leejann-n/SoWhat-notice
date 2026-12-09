// 예시 B의 미리 저장한 분석 결과 (FR-23). 예시를 실제 AI로 분석하다 실패하면 이 결과를 "예시 결과예요"와 함께 보여 준다.
// 원문이 "오늘 밤", "내일", "다음 주 금요일" 같은 상대 날짜라서 공지 날짜를 기준으로 날짜를 계산한다.
import type { AnalyzeResult } from "@/lib/ai/protocol";
import { addDays } from "@/lib/core/calendar";
import { resolveRelative } from "@/lib/core/dates";
import type { Item } from "@/lib/core/types";
import { EXAMPLE_B } from "@/lib/examples";

type Spec = Partial<Item> & Pick<Item, "id" | "type" | "text">;

function make(quote: string, spec: Spec): Item {
  const start = EXAMPLE_B.indexOf(quote);
  if (start < 0) throw new Error(`원문에 없는 근거: ${quote}`);
  return {
    needsReview: false,
    reviewReasons: [],
    origin: "ai",
    done: false,
    memo: { links: [], facts: [] },
    evidence: { quote, start, end: start + quote.length },
    ...spec,
  };
}

export function exampleBResult(noticeDate: string): AnalyzeResult {
  const tomorrow = addDays(noticeDate, 1);
  const nextFriday = resolveRelative("다음 주 금요일", noticeDate) ?? addDays(noticeDate, 7);
  return {
    rawText: EXAMPLE_B,
    title: "12월 오프라인 특강 안내",
    isNotice: true,
    items: [
      make("오늘 밤 11시까지 구글폼 (https://forms.gle/sowhat-demo)으로 신청해 주세요.", {
        id: "ex-apply",
        type: "deadline",
        text: "특강 신청 (구글폼)",
        due: { date: noticeDate, time: "23:00", raw: "오늘 밤 11시" },
        memo: {
          links: [{ url: "https://forms.gle/sowhat-demo", label: "특강 신청 구글폼" }],
          facts: [
            { label: "신청 방법", value: "구글폼" },
            { label: "정원", value: "30석 선착순" },
          ],
        },
      }),
      make("내일 오후 7시, 3층 세미나실에서", {
        id: "ex-attend",
        type: "deadline",
        text: "AI 서비스 기획 특강 참석",
        due: { date: tomorrow, time: "19:00", raw: "내일 오후 7시" },
        memo: {
          links: [],
          facts: [
            { label: "장소", value: "3층 세미나실" },
            { label: "일시", value: "내일 19:00" },
          ],
        },
      }),
      make("특강 후기는 다음 주 금요일까지 게시판에 올려 주세요.", {
        id: "ex-review",
        type: "deadline",
        text: "특강 후기 올리기",
        due: { date: nextFriday, raw: "다음 주 금요일" },
      }),
      make("노트북과 충전기를 꼭 챙겨 오세요.", { id: "ex-bring", type: "todo", text: "노트북과 충전기 챙기기" }),
      make("30석 선착순", { id: "ex-seat", type: "risk", text: "30석 선착순이라 늦으면 놓칠 수 있음" }),
      make("신청 후 불참하면 다음 특강 신청이 제한됩니다.", {
        id: "ex-noshow",
        type: "risk",
        text: "신청 후 불참하면 다음 특강 신청 제한",
      }),
      make("강의 중 녹음과 촬영은 금지입니다.", { id: "ex-record", type: "dont", text: "강의 중 녹음·촬영 금지" }),
    ],
  };
}
