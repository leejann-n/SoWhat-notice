import { describe, expect, it } from "vitest";
import { NOT_FOUND_TEXT } from "@/lib/core/chat";
import { scoreAnswer, summarizeChat } from "./score";

const find = { kind: "find" as const, must: ["a"], also: ["b"] };
const answer = (item_ids: string[], text = "답", quotes = 0) => ({
  text,
  item_ids,
  citations: Array.from({ length: quotes }, () => ({ notice_id: "n", quote: "q" })),
});

describe("scoreAnswer", () => {
  it("꼭 있어야 할 항목이 들어 있으면 맞다", () => {
    expect(scoreAnswer(find, answer(["a"])).correct).toBe(true);
    expect(scoreAnswer(find, answer(["a", "b"])).correct).toBe(true);
  });
  it("빠지거나 엉뚱한 항목이 섞이면 틀리다", () => {
    expect(scoreAnswer(find, answer(["b"])).reason).toContain("빠짐 a");
    expect(scoreAnswer(find, answer(["a", "z"])).reason).toContain("더함 z");
  });
  it("없는 내용은 카드가 없어야 맞다", () => {
    const none = { kind: "notFound" as const, must: [], also: [] };
    expect(scoreAnswer(none, answer([], NOT_FOUND_TEXT)).correct).toBe(true);
    expect(scoreAnswer(none, answer(["a"])).correct).toBe(false);
  });
  it("카드도 인용도 없는 일반 답은 근거 없는 답이다", () => {
    expect(scoreAnswer(find, answer([])).ungrounded).toBe(true);
    expect(scoreAnswer(find, answer([], "답", 1)).ungrounded).toBe(false);
    expect(scoreAnswer(find, answer([], NOT_FOUND_TEXT)).ungrounded).toBe(false);
  });
  it("답이 없으면 틀리다", () => {
    expect(scoreAnswer(find, null).correct).toBe(false);
  });
});

describe("summarizeChat", () => {
  it("정답률과 근거 없는 답 수를 센다", () => {
    const s = summarizeChat([
      { correct: true, ungrounded: false },
      { correct: false, ungrounded: true },
    ]);
    expect(s).toEqual({ total: 2, correct: 1, accuracy: 0.5, ungrounded: 1 });
  });
});

describe("채점 규칙", () => {
  it("거절 문장 뒤에 안내가 붙어도 근거 없는 답이 아니다", () => {
    expect(scoreAnswer(find, answer([], `${NOT_FOUND_TEXT}. 다른 걸 물어봐 주세요`)).ungrounded).toBe(false);
  });
  it("find는 같은 공지의 항목을 곁들여도 맞지만 다른 공지는 틀리다", () => {
    const e = { kind: "find" as const, must: ["01-0"], also: [] };
    expect(scoreAnswer(e, answer(["01-0", "01-1"])).correct).toBe(true);
    expect(scoreAnswer(e, answer(["01-0", "02-1"])).correct).toBe(false);
  });
});

describe("D39: 범위에 항목이 없을 때의 참고 카드", () => {
  const none = { kind: "range" as const, must: [], also: [], reference: "05-0" };
  it("카드 없이 답하면 맞다", () => {
    expect(scoreAnswer(none, answer([], "없어요")).correct).toBe(true);
  });
  it("가장 가까운 마감 1개를 '참고'와 함께 붙이면 맞다", () => {
    expect(scoreAnswer(none, answer(["05-0"], "없어요. 참고로 가장 가까운 마감이에요.")).correct).toBe(true);
  });
  it("'참고' 표시가 없으면 틀리다", () => {
    expect(scoreAnswer(none, answer(["05-0"], "없어요. 가장 가까운 마감이에요.")).correct).toBe(false);
  });
  it("가장 가까운 마감이 아니거나 2개 이상이면 틀리다", () => {
    expect(scoreAnswer(none, answer(["06-0"], "없어요. 참고로요.")).correct).toBe(false);
    expect(scoreAnswer(none, answer(["05-0", "06-0"], "없어요. 참고로요.")).correct).toBe(false);
  });
});
