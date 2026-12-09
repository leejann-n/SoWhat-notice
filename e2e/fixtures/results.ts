// 결과 화면 E2E용 모의 분석 결과 (예시 A·B, 긴 원문). 근거 위치는 원문에서 찾아 계산한다.
import type { AnalyzeResult } from "../../lib/ai/protocol";
import { EXAMPLE_B } from "../../lib/examples";
import type { Item } from "../../lib/core/types";

export const EXAMPLE_A = `[공지] 프로젝트 문서 제출 안내
12월 9일(수) 오후 12:30까지 질문게시판에 요구사항/기능명세 (PRD) 문서를 제출해 주세요. 제목은 "[이름] 프로젝트 문서 제출" 형식으로 작성합니다. 개발자에게 의뢰한다고 가정했을 때 질문이 없을 정도로 설명해 주세요. 디자인, 테마 등은 링크를 첨부하거나 직접 그려서 설명하고 PPT, PDF 등으로 제출합니다. 이 시각까지 제출되지 않으면, 이후 과정에 함께 참여하기 어려울 수 있습니다. 제출 이후 개발을 시작하지 않습니다.`;

type Spec = Partial<Item> & Pick<Item, "id" | "type" | "text">;

function make(raw: string, quote: string | null, spec: Spec): Item {
  const start = quote === null ? -1 : raw.indexOf(quote);
  if (quote !== null && start < 0) throw new Error(`원문에 없는 근거: ${quote}`);
  return {
    needsReview: false,
    reviewReasons: [],
    origin: "ai",
    done: false,
    memo: { links: [], facts: [] },
    evidence: quote === null ? null : { quote, start, end: start + quote.length },
    ...spec,
  };
}

/** 예시 A: 마감 1 · 할 일 4 · 놓치면 1 · 금지 1 (D21). 일부러 유형이 섞인 순서로 준다 */
export function exampleA(): AnalyzeResult {
  const q = (quote: string, spec: Spec) => make(EXAMPLE_A, quote, spec);
  return {
    rawText: EXAMPLE_A,
    title: "프로젝트 문서 제출 안내",
    isNotice: true,
    items: [
      q("제출 이후 개발을 시작하지 않습니다.", {
        id: "a-dont",
        type: "dont",
        text: "제출 이후 개발 시작하지 않기",
      }),
      q('제목은 "[이름] 프로젝트 문서 제출" 형식으로 작성합니다.', {
        id: "a-title",
        type: "todo",
        text: "제목 형식 「[이름] 프로젝트 문서 제출」 지키기",
      }),
      q("12월 9일(수) 오후 12:30까지 질문게시판에", {
        id: "a-deadline",
        type: "deadline",
        text: "PRD 문서 제출하기",
        detail: "질문게시판",
        due: { date: "2026-12-09", time: "12:30", raw: "12월 9일(수) 오후 12:30" },
      }),
      q("개발자에게 의뢰한다고 가정했을 때 질문이 없을 정도로 설명해 주세요.", {
        id: "a-detail",
        type: "todo",
        text: "개발자가 질문 없을 정도로 자세히 설명하기",
      }),
      q("이 시각까지 제출되지 않으면, 이후 과정에 함께 참여하기 어려울 수 있습니다.", {
        id: "a-risk",
        type: "risk",
        text: "미제출 시 이후 과정 참여가 어려울 수 있음",
      }),
      q("디자인, 테마 등은 링크를 첨부하거나 직접 그려서 설명", {
        id: "a-design",
        type: "todo",
        text: "디자인·테마는 링크나 그림으로 설명하기",
      }),
      q("PPT, PDF 등으로 제출합니다.", { id: "a-ppt", type: "todo", text: "PPT 또는 PDF로 제출하기" }),
    ],
  };
}

/** 예시 B: 마감 3 · 할 일 1 · 놓치면 2 · 금지 1. "특강 신청" 메모에 구글폼 링크 1개, "특강 참석" 메모에 장소·일시 (D37) */
export function exampleB(): AnalyzeResult {
  const q = (quote: string | null, spec: Spec) => make(EXAMPLE_B, quote, spec);
  return {
    rawText: EXAMPLE_B,
    title: "12월 오프라인 특강 안내",
    isNotice: true,
    items: [
      q("오늘 밤 11시까지 구글폼 (https://forms.gle/sowhat-demo)으로 신청해 주세요.", {
        id: "b-apply",
        type: "deadline",
        text: "특강 신청 (구글폼)",
        due: { date: "2026-12-09", time: "23:00", raw: "오늘 밤 11시" },
        memo: {
          links: [{ url: "https://forms.gle/sowhat-demo", label: "특강 신청 구글폼" }],
          // 실제 AI 배분(2026-12-09): 장소·특강 일시는 "특강 참석" 카드로 간다 (D37)
          facts: [
            { label: "일시", value: "12/9(수) 23:00" },
            { label: "신청 방법", value: "구글폼" },
            { label: "정원", value: "30석 선착순" },
          ],
        },
      }),
      q("내일 오후 7시, 3층 세미나실에서", {
        id: "b-attend",
        type: "deadline",
        text: "AI 서비스 기획 특강 참석",
        due: { date: "2026-12-10", time: "19:00", raw: "내일 오후 7시" },
        memo: {
          links: [],
          facts: [
            { label: "장소", value: "3층 세미나실" },
            { label: "일시", value: "12/10(목) 19:00" },
          ],
        },
      }),
      q("특강 후기는 다음 주 금요일까지 게시판에 올려 주세요.", {
        id: "b-review",
        type: "deadline",
        text: "특강 후기 올리기",
        due: { date: "2026-12-18", raw: "다음 주 금요일" },
      }),
      q("노트북과 충전기를 꼭 챙겨 오세요.", { id: "b-bring", type: "todo", text: "노트북과 충전기 챙기기" }),
      q("30석 선착순", { id: "b-seat", type: "risk", text: "30석 선착순이라 늦으면 놓칠 수 있음" }),
      q("신청 후 불참하면 다음 특강 신청이 제한됩니다.", {
        id: "b-noshow",
        type: "risk",
        text: "신청 후 불참하면 다음 특강 신청 제한",
      }),
      q("강의 중 녹음과 촬영은 금지입니다.", {
        id: "b-record",
        type: "dont",
        text: "강의 중 녹음·촬영 금지",
      }),
    ],
  };
}

/** 근거가 아주 아래에 있는 긴 원문: 스크롤이 실제로 일어나는지 본다 */
export function longNotice(): AnalyzeResult {
  const filler = Array.from(
    { length: 70 },
    (_, i) => `${i + 1}번째 안내 문장입니다. 읽어 보고 넘어가세요.`,
  ).join("\n");
  const raw = `${filler}\n마지막으로 계약서에 서명해서 제출하세요.\n${filler}`;
  return {
    rawText: raw,
    title: "긴 공지",
    isNotice: true,
    items: [
      make(raw, "마지막으로 계약서에 서명해서 제출하세요.", {
        id: "l-sign",
        type: "todo",
        text: "계약서 서명 제출",
      }),
      make(raw, "1번째 안내 문장입니다.", { id: "l-first", type: "todo", text: "첫 안내 읽기" }),
    ],
  };
}
