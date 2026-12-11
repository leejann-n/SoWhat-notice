import { describe, expect, it } from "vitest";
import {
  CHECK_CARDS_TEXT,
  describeToday,
  dropInvalidReference,
  extractDates,
  itemForCitation,
  mismatchedDates,
  NOT_FOUND_TEXT,
  OFF_TOPIC_TEXT,
  searchItems,
  selectRelevantNotices,
  sourceChips,
  settleAnswer,
  refuseWithoutEvidence,
  NOT_FOUND_HINT,
  suggestQuestions,
  toItemLites,
  verifyAnswer,
} from "./chat";
import type { ItemLite, RawAnswer } from "./chat";
import type { Item, Notice } from "./types";

function item(partial: Partial<Item> & Pick<Item, "id" | "type" | "text">): Item {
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
function notice(id: string, title: string, items: Item[], rawText = "원문", createdAt = "2026-12-08T01:00:00.000Z"): Notice {
  return { id, title, rawText, noticeDate: "2026-12-09", items, createdAt, updatedAt: createdAt, source: "text" };
}

const RAW = "금요일 12월 11일까지 과제를 내세요. 늦으면 감점입니다. 특강은 3층 세미나실에서 합니다.";
const at = (quote: string) => ({ quote, start: RAW.indexOf(quote), end: RAW.indexOf(quote) + quote.length });
const N1 = notice(
  "n1",
  "과제 공지",
  [
    item({ id: "d1", type: "deadline", text: "과제 제출", due: { date: "2026-12-11", time: "23:59", raw: "" }, evidence: at("과제를 내세요") }),
    item({ id: "d2", type: "deadline", text: "특강 신청", due: { date: "2026-12-09", time: "23:00", raw: "" }, memo: { links: [], facts: [{ label: "장소", value: "3층 세미나실" }] } }),
    item({ id: "r1", type: "risk", text: "늦으면 감점", evidence: at("늦으면 감점입니다") }),
    item({ id: "t1", type: "todo", text: "노트북 챙기기", done: true }),
  ],
  RAW,
);
const N2 = notice("n2", "송년회 안내", [item({ id: "d3", type: "deadline", text: "회비 입금", due: { date: "2026-12-18", raw: "" } })], "송년회 회비를 입금하세요", "2026-12-09T01:00:00.000Z");
const LITES = toItemLites([N1, N2]);

describe("describeToday", () => {
  it("서울 기준 날짜·요일·시각과 이번 주(월~일)", () => {
    expect(describeToday(new Date("2026-12-09T04:30:00Z"))).toEqual({
      date: "2026-12-09",
      weekday: "수",
      time: "13:30",
      weekStart: "2026-12-07",
      weekEnd: "2026-12-13",
    });
  });
  it("UTC로는 전날이어도 서울 날짜", () => {
    expect(describeToday(new Date("2026-12-08T15:10:00Z")).date).toBe("2026-12-09");
    expect(describeToday(new Date("2026-12-08T15:10:00Z")).time).toBe("00:10");
  });
});

describe("toItemLites", () => {
  it("id·공지·유형·문장·마감·완료·정보만 담는다(원문·근거 제외)", () => {
    const lite = LITES.find((l) => l.id === "d2")!;
    expect(lite).toEqual({
      id: "d2",
      noticeId: "n1",
      noticeTitle: "과제 공지",
      type: "deadline",
      text: "특강 신청",
      due: { date: "2026-12-09", time: "23:00" },
      done: false,
      facts: [{ label: "장소", value: "3층 세미나실" }],
    });
  });
});

describe("searchItems", () => {
  it("기간으로 거르면 날짜 있는 항목만, 일시순", () => {
    const found = searchItems(LITES, { from: "2026-12-07", to: "2026-12-13" });
    expect(found.map((i) => i.id)).toEqual(["d2", "d1"]);
  });
  it("유형·완료 여부", () => {
    expect(searchItems(LITES, { types: ["risk"] }).map((i) => i.id)).toEqual(["r1"]);
    expect(searchItems(LITES, { done: true }).map((i) => i.id)).toEqual(["t1"]);
  });
  it("키워드는 문장·공지 제목·정보에서 찾고, 모든 낱말이 있어야 한다", () => {
    expect(searchItems(LITES, { keyword: "세미나실" }).map((i) => i.id)).toEqual(["d2"]);
    expect(searchItems(LITES, { keyword: "송년회 입금" }).map((i) => i.id)).toEqual(["d3"]);
    expect(searchItems(LITES, { keyword: "송년회 과제" })).toEqual([]);
  });
  it("조건이 없으면 전부(최대 30개)", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ ...LITES[0], id: `x${i}` }));
    expect(searchItems(many, {})).toHaveLength(30);
  });
});

describe("extractDates · mismatchedDates", () => {
  it("M월 D일과 M/D를 잡고 시각·분수는 잡지 않는다", () => {
    expect(extractDates("12월 9일과 12/11 마감, 12:30, 1/2 이상")).toEqual([
      { month: 12, day: 9 },
      { month: 12, day: 11 },
      { month: 1, day: 2 },
    ]);
    expect(extractDates("오후 12:30까지")).toEqual([]);
    expect(extractDates("13월 40일")).toEqual([]);
  });
  it("카드 날짜에 없는 날짜만 돌려준다", () => {
    const cards = LITES.filter((l) => l.id === "d1" || l.id === "d2");
    expect(mismatchedDates("12월 11일 23:59까지예요", cards)).toEqual([]);
    expect(mismatchedDates("12월 12일까지예요", cards)).toEqual(["12/12"]);
  });
  it("카드가 없으면 날짜는 모두 확인 불가", () => {
    expect(mismatchedDates("12/11이에요", [])).toEqual(["12/11"]);
    expect(mismatchedDates("찾지 못했어요", [])).toEqual([]);
  });
});

describe("verifyAnswer (FR-37)", () => {
  const notices = [{ id: "n1", rawText: RAW }];

  it("없는 item_id와 중복은 버리고 날짜순으로 둔다", () => {
    const v = verifyAnswer({ text: "이번 주예요", item_ids: ["d1", "ghost", "d2", "d1"], citations: [] }, LITES, notices);
    expect(v.item_ids).toEqual(["d2", "d1"]);
  });

  it("원문에 있는 인용만 남기고, 원문의 그대로의 문장으로 바꾼다", () => {
    const v = verifyAnswer(
      {
        text: "t",
        item_ids: ["d1"],
        citations: [
          { notice_id: "n1", quote: "늦으면  감점입니다" }, // 공백만 다름
          { notice_id: "n1", quote: "원문에 없는 문장입니다" },
          { notice_id: "n2", quote: "송년회 회비" }, // 원문을 받지 않은 공지
          { notice_id: "nope", quote: "늦으면 감점입니다" },
        ],
      },
      LITES,
      notices,
    );
    expect(v.citations).toEqual([{ notice_id: "n1", quote: "늦으면 감점입니다" }]);
  });

  it("문장의 날짜가 카드와 다르면 badDates에 담는다", () => {
    const v = verifyAnswer({ text: "12월 12일까지예요", item_ids: ["d1"], citations: [] }, LITES, notices);
    expect(v.badDates).toEqual(["12/12"]);
  });
});

describe("settleAnswer", () => {
  it("날짜가 맞으면 그대로", () => {
    const answer = { text: "12/11이에요", item_ids: ["d1"], citations: [] };
    expect(settleAnswer({ ...answer, badDates: [] })).toEqual(answer);
  });
  it("계속 다르면 문장을 '아래 카드를 확인해 주세요'로 대신한다(카드는 남긴다)", () => {
    const settled = settleAnswer({ text: "12/12이에요", item_ids: ["d1"], citations: [], badDates: ["12/12"] });
    expect(settled).toEqual({ text: CHECK_CARDS_TEXT, item_ids: ["d1"], citations: [] });
  });
  it("카드가 없으면 찾지 못했다고 한다", () => {
    expect(settleAnswer({ text: "12/12", item_ids: [], citations: [], badDates: ["12/12"] }).text).toBe(NOT_FOUND_TEXT);
  });
});

describe("itemForCitation", () => {
  it("인용문과 근거가 겹치는 항목을 찾고, 후보가 여럿이면 답에 쓴 항목을 먼저", () => {
    expect(itemForCitation(N1, { notice_id: "n1", quote: "늦으면 감점입니다" })).toBe("r1");
    expect(itemForCitation(N1, { notice_id: "n1", quote: "원문에 없음" })).toBeNull();
    expect(itemForCitation(N1, { notice_id: "n1", quote: "3층 세미나실" })).toBeNull(); // 근거가 겹치는 항목이 없다
  });
});

describe("suggestQuestions", () => {
  const now = new Date("2026-12-09T04:00:00Z");
  it("오늘 마감이 있으면 '오늘 끝내야 할 거 뭐야?'가 맨 위, 모두 4개", () => {
    const q = suggestQuestions([N1, N2], now);
    expect(q).toHaveLength(4);
    expect(q.slice(0, 3)).toEqual(["오늘 끝내야 할 거 뭐야?", "이번 주 마감 알려줘", "놓치면 안 되는 거 있어?"]);
    expect(q[3]).toBe("송년회 안내에서 뭘 해야 해?"); // 가장 최근 공지
  });
  it("오늘 마감이 없으면 그 질문은 빠지고 4개를 채운다", () => {
    const q = suggestQuestions([N2], now);
    expect(q).not.toContain("오늘 끝내야 할 거 뭐야?");
    expect(q).toHaveLength(4);
    expect(q[0]).toBe("이번 주 마감 알려줘");
  });
  it("오늘 마감을 이미 끝냈으면 넣지 않는다", () => {
    const done = notice("n3", "끝낸 공지", [item({ id: "z", type: "deadline", text: "끝", done: true, due: { date: "2026-12-09", raw: "" } })]);
    expect(suggestQuestions([done], now)).not.toContain("오늘 끝내야 할 거 뭐야?");
  });
});

describe("selectRelevantNotices", () => {
  it("질문과 겹치는 공지의 원문만 고른다", () => {
    expect(selectRelevantNotices([N1, N2], "송년회 회비 얼마야?")).toEqual([{ id: "n2", rawText: "송년회 회비를 입금하세요" }]);
  });
  it("겹치는 낱말이 없으면 보내지 않는다", () => {
    expect(selectRelevantNotices([N1, N2], "날씨 어때?")).toEqual([]);
  });
  it("공지 수와 글자 수 상한을 지킨다", () => {
    const big = (id: string, n: number) => notice(id, "특강 공지", [], "특강 ".repeat(n));
    const picked = selectRelevantNotices([big("a", 10), big("b", 10), big("c", 10)], "특강", [], { maxNotices: 2, maxChars: 1000 });
    expect(picked.map((p) => p.id)).toHaveLength(2);
    const tooBig = selectRelevantNotices([big("a", 600)], "특강", [], { maxNotices: 3, maxChars: 1000 });
    expect(tooBig).toEqual([]);
  });
  it("직전 질문의 낱말도 본다(이어 묻기)", () => {
    expect(selectRelevantNotices([N1, N2], "그건 얼마야?", ["송년회 회비 알려줘"]).map((p) => p.id)).toEqual(["n2"]);
  });
});

describe("sourceChips", () => {
  it("인용마다 근거 칩(해당 항목 하이라이트로), 인용 없는 공지는 제목 칩", () => {
    const chips = sourceChips([N1, N2], {
      item_ids: ["r1", "d3"],
      citations: [{ notice_id: "n1", quote: "늦으면 감점입니다" }],
    });
    expect(chips).toEqual([
      { key: "c0", label: "❝ 근거 1", title: "과제 공지: 늦으면 감점입니다", href: "/notice/n1?item=r1" },
      { key: "nn2", label: "송년회 안내", title: "송년회 안내 결과 화면", href: "/notice/n2" },
    ]);
  });
  it("지워진 공지의 인용은 칩을 만들지 않는다", () => {
    expect(sourceChips([N2], { item_ids: [], citations: [{ notice_id: "n1", quote: "늦으면 감점입니다" }] })).toEqual([]);
  });
  it("카드도 인용도 없으면 칩이 없다", () => {
    expect(sourceChips([N1], { item_ids: [], citations: [] })).toEqual([]);
  });
});

describe("dropInvalidReference (D40)", () => {
  const TODAY = "2026-12-10";
  const lite = (id: string, over: Partial<ItemLite> = {}): ItemLite => ({
    id,
    noticeId: "n",
    noticeTitle: "공지",
    type: "deadline",
    text: id,
    due: { date: "2026-12-14", time: "22:00" },
    done: false,
    facts: [],
    ...over,
  });
  const items = [
    lite("near"),
    lite("far", { due: { date: "2026-12-20" } }),
    lite("past", { due: { date: "2026-12-01" } }),
    lite("todo", { type: "todo", due: { date: "2026-12-11" } }),
    lite("done", { done: true, due: { date: "2026-12-12" } }),
  ];
  const text = "이번 주에 낼 건 없어요. 참고로 가장 가까운 마감은 12/14예요.";
  const raw = (over: Partial<RawAnswer> = {}): RawAnswer => ({
    text,
    item_ids: ["near"],
    citations: [],
    query_kind: "period",
    reference_id: "near",
    ...over,
  });

  it("기간 질문의 가장 가까운 미완료 마감은 그대로 둔다", () => {
    expect(dropInvalidReference(raw(), items, TODAY)).toEqual({ text, item_ids: ["near"], citations: [] });
  });
  it("주제 질문이면 카드를 빼고 '참고' 문장을 지운다", () => {
    const out = dropInvalidReference(raw({ query_kind: "topic" }), items, TODAY);
    expect(out.item_ids).toEqual([]);
    expect(out.text).toBe("이번 주에 낼 건 없어요.");
  });
  it.each([
    ["가장 가까운 마감이 아니다", "far"],
    ["이미 지난 마감이다", "past"],
    ["마감이 아니라 할 일이다", "todo"],
    ["이미 끝낸 마감이다", "done"],
    ["저장된 항목에 없다", "ghost"],
  ])("%s → 카드와 '참고' 문장을 뺀다", (_why, id) => {
    const out = dropInvalidReference(raw({ item_ids: [id], reference_id: id }), items, TODAY);
    expect(out.item_ids).toEqual([]);
    expect(out.text).toBe("이번 주에 낼 건 없어요.");
  });
  it("참고가 아닌 다른 카드는 건드리지 않는다", () => {
    const out = dropInvalidReference(raw({ item_ids: ["todo", "far"], reference_id: "far" }), items, TODAY);
    expect(out.item_ids).toEqual(["todo"]);
  });
  it("남는 문장이 없으면 '찾지 못했어요'로 바꾼다", () => {
    const out = dropInvalidReference(raw({ text: "참고로 가장 가까운 마감이에요.", query_kind: "topic" }), items, TODAY);
    expect(out.text).toBe(NOT_FOUND_TEXT);
  });
  it("참고 표시(reference_id)가 없으면 그대로 둔다", () => {
    const plain = { text: "마감은 두 개예요.", item_ids: ["near", "far"], citations: [] };
    expect(dropInvalidReference({ ...plain, query_kind: "topic" }, items, TODAY)).toEqual(plain);
  });
  it("verifyAnswer에 오늘을 주면 같은 검사를 거친다", () => {
    const v = verifyAnswer(raw({ query_kind: "topic" }), items, [], TODAY);
    expect(v.item_ids).toEqual([]);
    expect(v.text).toBe("이번 주에 낼 건 없어요.");
  });
});

describe("refuseWithoutEvidence (D55)", () => {
  it("카드·인용이 0개인데 모델이 단정 문장을 썼으면 정해진 거절 문구 + 안내 한 줄로 바꾼다(존재를 단정하지 않는다)", () => {
    const { answer, replaced } = refuseWithoutEvidence({ text: "추가한 공지에서 시험 일정은 찾지 못했어요. 다음 달 시험은 없어요.", item_ids: [], citations: [] });
    expect(replaced).toBe(true);
    expect(answer.text).toBe(`${NOT_FOUND_TEXT}. ${NOT_FOUND_HINT}`);
    expect(answer.text.startsWith(NOT_FOUND_TEXT)).toBe(true);
    expect(answer.text).not.toMatch(/없어요|없습니다/);
    expect(answer.item_ids).toEqual([]);
  });
  it("완전히 엉뚱한 문장도 같다", () => {
    expect(refuseWithoutEvidence({ text: "시험은 1월 5일이에요", item_ids: [], citations: [] }).answer.text).toBe(`${NOT_FOUND_TEXT}. ${NOT_FOUND_HINT}`);
  });
  it("카드가 있으면 그대로 둔다", () => {
    const answer = { text: "12/11이에요", item_ids: ["d1"], citations: [] };
    expect(refuseWithoutEvidence(answer)).toEqual({ answer, replaced: false });
  });
  it("인용만 있어도(카드 0개) 그대로 둔다", () => {
    const answer = { text: "원문에 있어요", item_ids: [], citations: [{ notice_id: "n1", quote: "늦으면 감점입니다" }] };
    expect(refuseWithoutEvidence(answer)).toEqual({ answer, replaced: false });
  });
  it("이미 정해진 거절 문구 그대로면 바꾸지 않는다(대체로 세지 않는다)", () => {
    for (const text of [NOT_FOUND_TEXT, OFF_TOPIC_TEXT]) {
      const answer = { text, item_ids: [], citations: [] };
      expect(refuseWithoutEvidence(answer)).toEqual({ answer, replaced: false });
    }
  });
  it("공지와 무관한 질문의 거절 문구에 말이 붙었으면 그 거절 문구만 남긴다(안내 줄 없음)", () => {
    const { answer, replaced } = refuseWithoutEvidence({ text: `${OFF_TOPIC_TEXT}. 날씨는 맑아요`, item_ids: [], citations: [] });
    expect(replaced).toBe(true);
    expect(answer.text).toBe(OFF_TOPIC_TEXT);
  });
});
