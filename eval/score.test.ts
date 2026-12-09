// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Item, ItemType } from "@/lib/core/types";
import type { Answer, GoldItem } from "./answers";
import { scoreNotice, summarize, type NoticeScore, type Outcome } from "./score";

const RAW = "12월 15일(화)까지 동의서를 제출해 주세요. 휴대전화 사용은 금지입니다. 지각하면 감점됩니다.";

function item(type: ItemType, text: string, quote: string, extra: Partial<Item> = {}): Item {
  const start = RAW.indexOf(quote);
  return {
    id: text,
    type,
    text,
    evidence: start < 0 ? null : { quote, start, end: start + quote.length },
    needsReview: false,
    reviewReasons: [],
    origin: "ai",
    done: false,
    memo: { links: [], facts: [] },
    ...extra,
  };
}

const submit: GoldItem = {
  type: "deadline",
  text: "동의서 제출하기",
  due_date: "2026-12-15",
  quote: "12월 15일(화)까지 동의서를 제출",
};
const phone: GoldItem = { type: "dont", text: "휴대전화 쓰지 않기", quote: "휴대전화 사용은 금지" };

const answer = (items: GoldItem[], isNotice = true): Answer => ({
  noticeDate: "2026-12-09",
  isNotice,
  reviewed: false,
  items,
});

const ok = (items: Item[], isNotice = true): Outcome => ({
  ok: true,
  rawText: RAW,
  isNotice,
  items,
});

const due = (date: string, time?: string) => ({ due: { date, raw: "", ...(time && { time }) } });

describe("scoreNotice 매칭", () => {
  it("같은 유형이고 정답 근거의 절반 이상을 덮으면 문장이 달라도 맞힌다", () => {
    const score = scoreNotice(
      answer([submit]),
      ok([item("deadline", "서류 내기", "동의서를 제출해 주세요", due("2026-12-15"))]),
    );
    // 겹친 구간 "동의서를 제출" 8자 / 정답 근거 20자 = 40% → 아직 아니다
    expect(score.hit).toBe(0);

    const wide = scoreNotice(
      answer([submit]),
      ok([item("deadline", "서류 내기", "15일(화)까지 동의서를 제출", due("2026-12-15"))]),
    );
    expect(wide.hit).toBe(1);
  });

  it("근거가 없어도 문장 유사도 0.6 이상이면 맞힌다", () => {
    const score = scoreNotice(
      answer([submit]),
      ok([item("deadline", "동의서 제출", "원문에 없는 근거", due("2026-12-15"))]),
    );
    expect(score.hit).toBe(1);
  });

  it("예측 하나는 정답 하나에만 쓴다", () => {
    const score = scoreNotice(
      answer([submit, { ...submit, text: "동의서 제출" }]),
      ok([item("deadline", "동의서 제출하기", submit.quote, due("2026-12-15"))]),
    );
    expect(score).toMatchObject({ goldRequired: 2, hit: 1, predCounted: 1, tp: 1 });
    expect(score.missed).toHaveLength(1);
  });

  it("남는 예측은 틀린 항목으로 센다", () => {
    const score = scoreNotice(
      answer([phone]),
      ok([
        item("dont", "휴대전화 쓰지 않기", phone.quote),
        item("todo", "아무 말", "원문에 없는 근거"),
      ]),
    );
    expect(score).toMatchObject({ predCounted: 2, tp: 1 });
    expect(score.extra.map((e) => e.text)).toEqual(["아무 말"]);
  });

  it("altTypes에 있는 유형은 같은 유형으로 본다", () => {
    const score = scoreNotice(
      answer([{ ...phone, type: "risk", altTypes: ["dont"] }]),
      ok([item("dont", "휴대전화 쓰지 않기", phone.quote)]),
    );
    expect(score).toMatchObject({ hit: 1, typeTotal: 1, typeCorrect: 1 });
  });
});

describe("optional 항목", () => {
  it("맞히면 정밀도에서 빼고, 놓쳐도 재현율에 넣지 않는다", () => {
    const optional: GoldItem = { ...phone, optional: true };
    const found = scoreNotice(answer([optional]), ok([item("dont", phone.text, phone.quote)]));
    expect(found).toMatchObject({ goldRequired: 0, hit: 0, predCounted: 0, tp: 0 });
    expect(found.typeTotal).toBe(0);

    const missed = scoreNotice(answer([optional]), ok([]));
    expect(missed).toMatchObject({ goldRequired: 0, predCounted: 0 });
    expect(missed.missed).toEqual([]);
  });

  it("필수 항목이 optional보다 먼저 예측을 가져간다", () => {
    const score = scoreNotice(
      answer([{ ...phone, optional: true }, phone]),
      ok([item("dont", phone.text, phone.quote)]),
    );
    expect(score).toMatchObject({ goldRequired: 1, hit: 1 });
  });
});

describe("optional 항목의 날짜", () => {
  const optionalSubmit: GoldItem = { ...submit, optional: true, due_time: "14:00" };

  it("optional과 짝지어진 결과도 날짜가 있으면 날짜 정확도에 넣는다", () => {
    const wrong = scoreNotice(
      answer([optionalSubmit]),
      ok([item("deadline", submit.text, submit.quote, due("2026-12-15", "14:30"))]),
    );
    expect(wrong).toMatchObject({ dateTotal: 1, dateCorrect: 0, hit: 0, tp: 0, goldRequired: 0 });
    expect(wrong.dateErrors).toHaveLength(1);

    const right = scoreNotice(
      answer([optionalSubmit]),
      ok([item("deadline", submit.text, submit.quote, due("2026-12-15", "14:00"))]),
    );
    expect(right).toMatchObject({ dateTotal: 1, dateCorrect: 1, typeTotal: 0 });
  });

  it("짝이 없는 optional은 날짜를 채점하지 않는다", () => {
    expect(scoreNotice(answer([optionalSubmit]), ok([]))).toMatchObject({ dateTotal: 0 });
  });
});

describe("유형 정확도", () => {
  it("유형만 틀린 항목은 재현율에서 놓침, 유형 정확도에서 오답이다", () => {
    const score = scoreNotice(
      answer([phone, submit]),
      ok([
        item("risk", phone.text, phone.quote),
        item("deadline", submit.text, submit.quote, due("2026-12-15")),
      ]),
    );
    expect(score).toMatchObject({ hit: 1, typeTotal: 2, typeCorrect: 1 });
    expect(score.typeErrors).toEqual([{ text: phone.text, expected: "dont", actual: "risk" }]);
  });
});

describe("날짜 정확도", () => {
  const timed: GoldItem = { ...submit, due_time: "18:00" };

  it.each([
    ["날짜와 시각이 같으면 정답", due("2026-12-15", "18:00"), 1],
    ["시각이 1분 달라도 오답", due("2026-12-15", "18:01"), 0],
    ["시각이 빠지면 오답", due("2026-12-15"), 0],
  ])("%s", (_name, predicted, correct) => {
    const score = scoreNotice(
      answer([timed]),
      ok([item("deadline", submit.text, submit.quote, predicted)]),
    );
    expect(score).toMatchObject({ dateTotal: 1, dateCorrect: correct });
  });

  it("정답에 시각이 없는데 시각을 붙이면 오답", () => {
    const score = scoreNotice(
      answer([submit]),
      ok([item("deadline", submit.text, submit.quote, due("2026-12-15", "23:59"))]),
    );
    expect(score.dateCorrect).toBe(0);
    expect(score.dateErrors).toEqual([
      { text: submit.text, expected: "2026-12-15", actual: "2026-12-15 23:59" },
    ]);
  });

  it("날짜가 있는 할 일 정답은 예측에 날짜가 있을 때만 채점한다", () => {
    const todo: GoldItem = { ...submit, type: "todo", altTypes: ["deadline"] };
    const noDate = scoreNotice(answer([todo]), ok([item("todo", todo.text, todo.quote)]));
    expect(noDate).toMatchObject({ hit: 1, dateTotal: 0 });

    const wrong = scoreNotice(
      answer([todo]),
      ok([item("deadline", todo.text, todo.quote, due("2026-12-16"))]),
    );
    expect(wrong).toMatchObject({ hit: 1, dateTotal: 1, dateCorrect: 0 });
  });
});

describe("expectReview", () => {
  const flagged: GoldItem = { ...submit, expectReview: true };

  it("needsReview가 떠야 맞힌 것으로 친다", () => {
    const quiet = scoreNotice(
      answer([flagged]),
      ok([item("deadline", submit.text, submit.quote, due("2026-12-15"))]),
    );
    expect(quiet).toMatchObject({ hit: 0, tp: 0, predCounted: 1 });
    expect(quiet).toMatchObject({ expectReviewTotal: 1, expectReviewHit: 0, dateTotal: 1 });
    expect(quiet.reviewMisses).toEqual([submit.text]);

    const raised = scoreNotice(
      answer([flagged]),
      ok([
        item("deadline", submit.text, submit.quote, {
          ...due("2026-12-15"),
          needsReview: true,
        }),
      ]),
    );
    expect(raised).toMatchObject({ hit: 1, expectReviewHit: 1 });
  });
});

describe("근거 검증과 공지 판별, 실패", () => {
  it("근거가 있는 예측의 비율을 센다", () => {
    const score = scoreNotice(
      answer([phone]),
      ok([item("dont", phone.text, phone.quote), item("todo", "x", "없는 근거")]),
    );
    expect(score).toMatchObject({ evidenceTotal: 2, evidencePassed: 1 });
  });

  it("isNotice를 비교한다", () => {
    expect(scoreNotice(answer([], false), ok([], false)).isNoticeCorrect).toBe(true);
    expect(scoreNotice(answer([], false), ok([], true)).isNoticeCorrect).toBe(false);
  });

  it("분석에 실패한 공지는 필수 정답을 모두 놓친 것으로 센다", () => {
    const score = scoreNotice(answer([submit, phone]), { ok: false, code: "TOO_MANY_ITEMS" });
    expect(score).toMatchObject({
      goldRequired: 2,
      hit: 0,
      predCounted: 0,
      isNoticeCorrect: false,
      error: "TOO_MANY_ITEMS",
    });
    expect(score.missed).toHaveLength(2);
  });
});

describe("묶음(group) 정답", () => {
  const bundle: GoldItem = {
    type: "todo",
    text: "도시락·물·필기도구 챙기기",
    quote: "도시락, 물, 필기도구",
    group: true,
  };
  const LIST = "목록: 도시락, 물, 필기도구. 늦지 마세요.";
  const part = (text: string, quote: string, type: ItemType = "todo"): Item => {
    const start = LIST.indexOf(quote);
    return { ...item(type, text, "없음"), evidence: { quote, start, end: start + quote.length } };
  };
  const listed = (items: Item[]): Outcome => ({ ok: true, rawText: LIST, isNotice: true, items });

  it("근거 범위 안에서 여러 개로 나뉘어도 하나의 맞힘이다", () => {
    const score = scoreNotice(
      answer([bundle]),
      listed([part("점심 싸기", "도시락"), part("마실 것", "물"), part("펜", "필기도구")]),
    );
    expect(score).toMatchObject({ goldRequired: 1, hit: 1, predCounted: 1, tp: 1 });
    expect(score).toMatchObject({ typeTotal: 1, typeCorrect: 1 });
    expect(score.extra).toEqual([]);
  });

  it("범위를 벗어난 근거와 다른 유형은 묶지 않는다", () => {
    const score = scoreNotice(
      answer([bundle]),
      listed([
        part("점심 싸기", "도시락"),
        part("서두르기", "늦지 마세요"),
        part("마실 것", "물", "dont"),
      ]),
    );
    expect(score).toMatchObject({ hit: 1, predCounted: 3, tp: 1 });
    expect(score.extra.map((e) => e.text)).toEqual(["서두르기", "마실 것"]);
  });

  it("group이 아니면 나뉜 항목은 틀린 항목이다", () => {
    const score = scoreNotice(
      answer([{ ...bundle, group: undefined, quote: "도시락" }]),
      listed([part("점심 싸기", "도시락"), part("펜", "필기도구")]),
    );
    expect(score).toMatchObject({ predCounted: 2, tp: 1 });
  });

  it("quoteEnd가 있으면 quote부터 quoteEnd까지가 범위다", () => {
    const score = scoreNotice(
      answer([{ ...bundle, quote: "도시락", quoteEnd: "필기도구" }]),
      listed([part("마실 것", "물"), part("펜", "필기도구")]),
    );
    expect(score).toMatchObject({ hit: 1, predCounted: 1, tp: 1 });
  });
});

describe("summarize", () => {
  const base = scoreNotice(answer([], false), ok([], false));
  const score = (extra: Partial<NoticeScore>): NoticeScore => ({ ...base, ...extra });

  it("공지를 합쳐서 비율을 내고 목표 통과를 판정한다", () => {
    const summary = summarize([
      { ms: 1000, score: score({ goldRequired: 10, hit: 9, predCounted: 10, tp: 7 }) },
      { ms: 3000, score: score({ goldRequired: 10, hit: 8, predCounted: 10, tp: 8 }) },
    ]);
    expect(summary.recall).toBe(0.85);
    expect(summary.precision).toBe(0.75);
    expect(summary.passed).toMatchObject({ recall: true, precision: false });
    expect(summary).toMatchObject({ avgMs: 2000, maxMs: 3000, isNoticeAccuracy: 1 });
  });

  it("셀 것이 없는 지표는 null이고 통과로 치지 않는다", () => {
    const summary = summarize([{ ms: 10, score: base }]);
    expect(summary.dateAccuracy).toBeNull();
    expect(summary.passed.dateAccuracy).toBe(false);
  });
});
