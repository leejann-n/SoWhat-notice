import { beforeEach, describe, expect, it } from "vitest";
import { aiResultSchema } from "../ai/schema";
import { normalizeText } from "./normalize";
import { postProcess } from "./pipeline";
import type { Item } from "./types";

const NOTICE = "2026-12-09";

// PRD 17.1 예시 A
const rawA = normalizeText(`[공지] 프로젝트 문서 제출 안내
12월 9일(수) 오후 12:30까지 질문게시판에 요구사항/기능명세 (PRD) 문서를 제출해 주세요. 제목은 "[이름] 프로젝트 문서 제출" 형식으로 작성합니다. 개발자에게 의뢰한다고 가정했을 때 질문이 없을 정도로 설명해 주세요. 디자인, 테마 등은 링크를 첨부하거나 직접 그려서 설명하고 PPT, PDF 등으로 제출합니다. 이 시각까지 제출되지 않으면, 이후 과정에 함께 참여하기 어려울 수 있습니다. 제출 이후 개발을 시작하지 않습니다.`);

// PRD 12장 예시 응답 + 생략된 할 일 3개 (D21)
const responseA = aiResultSchema.parse({
  is_notice: true,
  title: "프로젝트 문서 제출 안내",
  items: [
    {
      type: "deadline",
      text: "PRD 문서 제출",
      detail: "질문게시판",
      due_raw: "12월 9일(수) 오후 12:30",
      due_date: "2026-12-09",
      due_time: "12:30",
      quote: "12월 9일(수) 오후 12:30까지 질문게시판에",
      confidence: "high",
      memo: {
        links: [],
        facts: [
          { label: "제출처", value: "질문게시판" },
          { label: "기타", value: "PPT 또는 PDF" },
        ],
      },
    },
    {
      type: "todo",
      text: "제목 형식 「[이름] 프로젝트 문서 제출」 지키기",
      quote: '"[이름] 프로젝트 문서 제출" 형식으로',
      confidence: "high",
    },
    {
      type: "risk",
      text: "미제출 시 이후 과정 참여가 어려울 수 있음",
      quote: "이 시각까지 제출되지 않으면, 이후 과정에 함께 참여하기 어려울 수 있습니다.",
      confidence: "high",
    },
    { type: "dont", text: "제출 후 개발 시작하지 않기", quote: "제출 이후 개발을 시작하지 않습니다.", confidence: "high" },
    {
      type: "todo",
      text: "개발자가 질문 없을 정도로 자세히 설명하기",
      quote: "개발자에게 의뢰한다고 가정했을 때 질문이 없을 정도로 설명해 주세요.",
      confidence: "high",
    },
    {
      type: "todo",
      text: "PPT 또는 PDF로 제출하기",
      quote: "PPT, PDF 등으로 제출합니다.",
      confidence: "high",
    },
    {
      type: "todo",
      text: "디자인·테마는 링크나 그림으로 설명하기",
      quote: "디자인, 테마 등은 링크를 첨부하거나 직접 그려서 설명",
      confidence: "high",
    },
  ],
});

const one = (over: object, raw = "내일 오후 3시까지 보고서를 내세요.") =>
  postProcess(
    aiResultSchema.parse({
      is_notice: true,
      title: "t",
      items: [{ type: "todo", text: "보고서 내기", quote: raw, confidence: "high", ...over }],
    }),
    raw,
    NOTICE,
  )[0];

describe("postProcess: 예시 A", () => {
  let items: Item[] = [];
  beforeEach(() => {
    items = postProcess(responseA, rawA, NOTICE);
  });

  it("마감 1 · 할 일 4 · 놓치면 1 · 금지 1", () => {
    expect(items.map((i) => i.type)).toEqual(["deadline", "todo", "todo", "todo", "todo", "risk", "dont"]);
  });

  it("모두 근거 위치가 있고 원문과 일치한다", () => {
    for (const item of items) {
      expect(item.evidence).not.toBeNull();
      expect(rawA.slice(item.evidence!.start, item.evidence!.end)).toBe(item.evidence!.quote);
    }
  });

  it("확인 필요 없이 저장 가능한 Item 모양", () => {
    expect(items.every((i) => !i.needsReview && !i.done && i.origin === "ai")).toBe(true);
    expect(new Set(items.map((i) => i.id)).size).toBe(7);
    expect(items[0].due).toEqual({ date: "2026-12-09", time: "12:30", raw: "12월 9일(수) 오후 12:30" });
    expect(items[0].memo.facts).toHaveLength(2);
  });

  it("같은 유형 안에서는 원문 등장 순서", () => {
    expect(items.slice(1, 5).map((i) => i.text)).toEqual([
      "제목 형식 「[이름] 프로젝트 문서 제출」 지키기",
      "개발자가 질문 없을 정도로 자세히 설명하기",
      "디자인·테마는 링크나 그림으로 설명하기",
      "PPT 또는 PDF로 제출하기",
    ]);
  });

  it("같은 입력이면 같은 결과, id는 바꿔 끼울 수 있다", () => {
    expect(postProcess(responseA, rawA, NOTICE)).toEqual(items);
    let n = 0;
    expect(postProcess(responseA, rawA, NOTICE, () => `x${++n}`)[0].id).toBe("x1");
  });
});

describe("postProcess: 보정과 확인 필요", () => {
  it("공지가 아니면 빈 목록", () => {
    expect(postProcess({ ...responseA, is_notice: false }, rawA, NOTICE)).toEqual([]);
  });

  it("항목은 최대 20개", () => {
    const many = {
      ...responseA,
      items: Array.from({ length: 25 }, (_, n) => ({
        ...responseA.items[1],
        text: "가나다라마바사아자차카타파하거너더러머버서어저처커"[n].repeat(10),
        quote: `없는 문장 ${n}`,
      })),
    };
    expect(postProcess(many, rawA, NOTICE)).toHaveLength(20);
  });

  it("일시 있는 todo → deadline은 조용히 고치고, 시각은 코드가 계산", () => {
    const item = one({ due_raw: "내일 오후 3시", due_date: "2026-12-11", due_time: "03:00" });
    expect(item).toMatchObject({ type: "deadline", needsReview: false, reviewReasons: [] });
    expect(item.due).toEqual({ date: "2026-12-10", time: "15:00", raw: "내일 오후 3시" });
  });

  it("일시 없는 deadline → todo + 확인 필요", () => {
    expect(one({ type: "deadline" })).toMatchObject({
      type: "todo",
      needsReview: true,
      reviewReasons: ["type_corrected"],
    });
  });

  it("'12월 9일(목)'은 값을 두고 확인 필요", () => {
    const item = one({ type: "deadline", due_raw: "12월 9일(목)", due_date: "2026-12-09" });
    expect(item).toMatchObject({ type: "deadline", needsReview: true, due: { date: "2026-12-09" } });
  });

  it("risk의 일시는 버리고, 버린 날짜로는 표시하지 않는다", () => {
    const item = one({ type: "risk", due_raw: "12월 9일(목)", due_date: "2026-12-09" });
    expect(item.due).toBeUndefined();
    expect(item.needsReview).toBe(false);
  });

  it("요일만 있으면 날짜를 짐작하고 date_ambiguous", () => {
    const item = one({ type: "deadline", due_raw: "금요일까지", due_date: "2026-12-18" });
    expect(item.due).toEqual({ date: "2026-12-11", raw: "금요일까지" });
    expect(item).toMatchObject({ needsReview: true, reviewReasons: ["date_ambiguous"] });
  });

  it("짐작한 날짜라도 시각이 틀린 형식이면 date_invalid만", () => {
    const item = one({ type: "deadline", due_raw: "금요일", due_time: "25:00" });
    expect(item.reviewReasons).toEqual(["date_invalid"]);
  });

  it("risk의 요일은 버리고 표시하지 않는다", () => {
    expect(one({ type: "risk", due_raw: "금요일" })).toMatchObject({ needsReview: false, reviewReasons: [] });
  });

  it("AI 시각이 틀린 형식이면 시각을 비우고 확인 필요", () => {
    const item = one({ type: "deadline", due_raw: "내일", due_time: "25:00" });
    expect(item.due).toEqual({ date: "2026-12-10", raw: "내일" });
    expect(item.needsReview).toBe(true);
  });

  it("원문 표현에 시각이 없는데 AI가 시각을 붙였으면 지운다 (D30)", () => {
    const item = one({ type: "deadline", due_raw: "내일", due_time: "09:00" });
    expect(item.due).toEqual({ date: "2026-12-10", raw: "내일" });
    expect(one({ type: "deadline", due_raw: "12월 15일", due_date: "2026-12-15", due_time: "23:59" }).due)
      .toEqual({ date: "2026-12-15", raw: "12월 15일" });
  });

  it("원문 표현에 시각 표현이 있으면 코드가 못 읽는 경우에도 AI 시각을 쓴다", () => {
    expect(one({ type: "deadline", due_raw: "내일 오후", due_time: "15:00" }).due?.time).toBe("15:00");
    expect(one({ type: "deadline", due_raw: "내일 7시", due_time: "19:00" }).due?.time).toBe("19:00");
  });

  it.each([
    ["low 확신", { confidence: "low" }, "low_confidence"],
    ["근거 실패", { quote: "원문에 없는 문장" }, "evidence_not_found"],
    ["날짜 실패", { type: "deadline", due_raw: "12월 9일(목)", due_date: "2026-12-09" }, "date_invalid"],
    ["text 60자 초과", { text: "가".repeat(61) }, "truncated"],
    ["detail 100자 초과", { detail: "가".repeat(101) }, "truncated"],
  ])("%s → 확인 필요와 이유", (_, over, reason) => {
    expect(one(over)).toMatchObject({ needsReview: true, reviewReasons: [reason] });
  });

  it("긴 글은 자르고, 근거 실패는 null", () => {
    const item = one({ text: "가".repeat(61), detail: "나".repeat(101), quote: "없는 문장" });
    expect(item.text).toHaveLength(60);
    expect(item.detail).toHaveLength(100);
    expect(item.evidence).toBeNull();
  });

  it("원문에 없는 주소와 javascript: 주소는 메모에서 빠진다", () => {
    const item = one({
      memo: {
        links: [
          { url: "https://evil.com", label: "x" },
          { url: "javascript:alert(1)", label: "y" },
        ],
        facts: [],
      },
    });
    expect(item.memo.links).toEqual([]);
  });
});

describe("postProcess: 한 문장에 할 일 두 개 (D9)", () => {
  it("예시 A의 디자인 설명 / PPT·PDF 제출은 같은 문장을 인용해도 합치지 않는다", () => {
    const sentence = "디자인, 테마 등은 링크를 첨부하거나 직접 그려서 설명하고 PPT, PDF 등으로 제출합니다.";
    const sameQuote = {
      ...responseA,
      items: responseA.items.map((i) =>
        i.text.startsWith("PPT") || i.text.startsWith("디자인") ? { ...i, quote: sentence } : i,
      ),
    };
    const items = postProcess(sameQuote, rawA, NOTICE);
    expect(items).toHaveLength(7);
    expect(items.filter((i) => i.evidence?.quote === sentence).map((i) => i.text)).toEqual([
      "PPT 또는 PDF로 제출하기",
      "디자인·테마는 링크나 그림으로 설명하기",
    ]);
  });
});

describe("postProcess: 예시 B (FR-35 확인)", () => {
  // PRD 17.1 예시 B
  const rawB = normalizeText(`[공지] 12월 오프라인 특강 안내
내일 오후 7시, 3층 세미나실에서 'AI 서비스 기획' 특강이 열립니다. 참석하실 분은 오늘 밤 11시까지 구글폼 (https://forms.gle/sowhat-demo)으로 신청해 주세요. 노트북과 충전기를 꼭 챙겨 오세요. 30석 선착순이며, 신청 후 불참하면 다음 특강 신청이 제한됩니다. 강의 중 녹음과 촬영은 금지입니다. 특강 후기는 다음 주 금요일까지 게시판에 올려 주세요.`);

  it("'특강 신청' 메모에 구글폼 링크 1개와 장소·일시·정원·신청 방법 4개", () => {
    const response = aiResultSchema.parse({
      is_notice: true,
      title: "12월 오프라인 특강 안내",
      items: [
        {
          type: "deadline",
          text: "특강 신청 (구글폼)",
          due_raw: "오늘 밤 11시",
          due_date: "2026-12-09",
          due_time: "23:00",
          quote: "참석하실 분은 오늘 밤 11시까지 구글폼 (https://forms.gle/sowhat-demo)으로 신청해 주세요.",
          confidence: "high",
          memo: {
            links: [{ url: "https://forms.gle/sowhat-demo", label: "특강 신청 구글폼" }],
            facts: [
              { label: "장소", value: "3층 세미나실" },
              { label: "일시", value: "12/10(목) 19:00", raw: "내일 오후 7시" },
              { label: "정원", value: "30석 · 선착순" },
              { label: "신청 방법", value: "구글폼" },
            ],
          },
        },
      ],
    });
    const [item] = postProcess(response, rawB, NOTICE);
    expect(item.due).toEqual({ date: "2026-12-09", time: "23:00", raw: "오늘 밤 11시" });
    expect(item.memo.links).toEqual([{ url: "https://forms.gle/sowhat-demo", label: "특강 신청 구글폼" }]);
    expect(item.memo.facts).toEqual([
      { label: "장소", value: "3층 세미나실" },
      { label: "일시", value: "12/10(목) 19:00" },
      { label: "정원", value: "30석 · 선착순" },
      { label: "신청 방법", value: "구글폼" },
    ]);
  });
});

// 예시 B "다음 주 금요일"은 코드가 직접 계산하는 표현이라 AI가 날짜·시각을 어떻게 적어도 확인 필요가 붙지 않는다
describe("코드가 계산하는 상대 날짜는 확인 필요가 되지 않는다 (예시 B 후기)", () => {
  const raw = normalizeText("특강 후기는 다음 주 금요일까지 게시판에 올려 주세요.");
  const quote = "특강 후기는 다음 주 금요일까지 게시판에 올려 주세요.";
  const variants: [string, Record<string, unknown>][] = [
    ["날짜·시각 없음", {}],
    ["정확한 날짜", { due_date: "2026-12-18" }],
    ["틀린 날짜", { due_date: "2026-12-11" }],
    ["23:59를 붙임", { due_date: "2026-12-18", due_time: "23:59" }],
    ["00:00을 붙임", { due_date: "2026-12-18", due_time: "00:00" }],
    ["까지 포함한 표현", { due_raw: "다음 주 금요일까지", due_date: "2026-12-18" }],
  ];
  it.each(variants)("%s", (_name, extra) => {
    const ai = aiResultSchema.parse({
      is_notice: true,
      title: "특강",
      items: [{ type: "deadline", text: "특강 후기 올리기", due_raw: "다음 주 금요일", quote, confidence: "high", memo: { links: [], facts: [] }, ...extra }],
    });
    const [item] = postProcess(ai, raw, NOTICE);
    expect(item.reviewReasons).toEqual([]);
    expect(item.due).toMatchObject({ date: "2026-12-18" });
    expect(item.due?.time).toBeUndefined();
  });
});
