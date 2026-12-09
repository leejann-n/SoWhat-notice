import { describe, expect, it } from "vitest";
import { dedupe, similarity } from "./dedupe";
import type { Item } from "./types";

const make = (id: string, over: Partial<Item> = {}): Item => ({
  id,
  type: "todo",
  text: id,
  evidence: null,
  needsReview: false,
  reviewReasons: [],
  origin: "ai",
  done: false,
  memo: { links: [], facts: [] },
  ...over,
});
const ev = (start: number) => ({ quote: "근거", start, end: start + 2 });

describe("similarity", () => {
  it("공백·문장부호를 무시하고 비교한다", () => {
    expect(similarity("PDF로 제출하기", "PDF로  제출하기.")).toBe(1);
    expect(similarity("", "")).toBe(1);
    expect(similarity("가나다라", "마바사아")).toBe(0);
  });
});

describe("dedupe (FR-07)", () => {
  it("같은 근거 + 유사도 0.5 이상은 하나로", () => {
    expect(similarity("충전기 챙기기", "충전기 가져오기")).toBeGreaterThanOrEqual(0.5);
    expect(similarity("충전기 챙기기", "충전기 가져오기")).toBeLessThan(0.85);
    const out = dedupe([make("충전기 챙기기", { evidence: ev(0) }), make("충전기 가져오기", { evidence: ev(0) })]);
    expect(out.map((i) => i.text)).toEqual(["충전기 챙기기"]);
  });

  it("근거가 같아도 문장이 다르면 둘 다 남긴다", () => {
    const out = dedupe([make("디자인 설명하기", { evidence: ev(0) }), make("PDF로 제출하기", { evidence: ev(0) })]);
    expect(out).toHaveLength(2);
  });

  it("유사도 0.5~0.85는 근거가 다르면 남긴다", () => {
    const out = dedupe([make("충전기 챙기기", { evidence: ev(0) }), make("충전기 가져오기", { evidence: ev(5) })]);
    expect(out).toHaveLength(2);
  });

  it("같은 유형·유사도 0.85 이상은 하나로", () => {
    const out = dedupe([make("노트북과 충전기를 꼭 챙겨 오기"), make("노트북과 충전기 꼭 챙겨 오기")]);
    expect(out).toHaveLength(1);
  });

  it("유형이 다르면 합치지 않는다", () => {
    const out = dedupe([make("a", { evidence: ev(0) }), make("b", { type: "risk", evidence: ev(0) })]);
    expect(out).toHaveLength(2);
  });

  it("근거도 문장도 다르면 둘 다 남긴다", () => {
    expect(dedupe([make("충전기 챙기기"), make("후기 올리기")])).toHaveLength(2);
    expect(dedupe([make("충전기 챙기기", { evidence: ev(0) }), make("후기 올리기", { evidence: ev(5) })])).toHaveLength(2);
  });

  it("합쳐서 근거가 생기면 '근거 없음' 이유는 지운다", () => {
    const [merged] = dedupe([
      make("제출하기", { needsReview: true, reviewReasons: ["evidence_not_found"] }),
      make("제출하기", { evidence: ev(3) }),
    ]);
    expect(merged).toMatchObject({ needsReview: false, reviewReasons: [] });
  });

  it("합칠 때 빠진 값을 채우고 확인 필요는 유지한다", () => {
    const link = { url: "https://a.com", label: "a" };
    const fact = { label: "장소", value: "3층" };
    const [merged] = dedupe([
      make("제출하기", { memo: { links: [link], facts: [] } }),
      make("제출하기", {
        detail: "게시판",
        evidence: ev(3),
        needsReview: true,
        reviewReasons: ["low_confidence"],
        memo: { links: [link], facts: [fact] },
      }),
    ]);
    expect(merged).toMatchObject({ detail: "게시판", evidence: ev(3), needsReview: true, reviewReasons: ["low_confidence"] });
    expect(merged.memo).toEqual({ links: [link], facts: [fact] });
  });
});
