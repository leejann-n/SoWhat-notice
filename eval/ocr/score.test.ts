// @vitest-environment node
import { describe, expect, it } from "vitest";
import { diffSpan, editDistance, normalizeOcr, scoreOcr, summarizeOcr } from "./score";

describe("normalizeOcr", () => {
  it("NFC로 합치고 공백·줄바꿈·탭을 모두 지운다", () => {
    expect(normalizeOcr("가가 나\n\t다　라")).toBe("가가나다라");
    expect(normalizeOcr("a b\r\nc\td")).toBe("abcd");
  });
  it("이모지와 ◀를 지운다(※ · ~ 같은 글자는 남긴다)", () => {
    expect(normalizeOcr("📅  12월 ◀ 17일 🎟 ※ 무료 · 9시~10시 📝️")).toBe("12월17일※무료·9시~10시");
  });
});

describe("editDistance", () => {
  it("글자 단위로 센다(치환·삽입·삭제 각 1)", () => {
    expect(editDistance("", "")).toBe(0);
    expect(editDistance("가나다", "가나다")).toBe(0);
    expect(editDistance("가나다", "가라다")).toBe(1);
    expect(editDistance("가나다", "가다")).toBe(1);
    expect(editDistance("가다", "가나다라")).toBe(2);
    expect(editDistance("😀a", "a")).toBe(1); // 코드 포인트 단위
  });
});

describe("scoreOcr / summarizeOcr", () => {
  it("공백·줄바꿈 차이는 감점하지 않고, 틀린 글자 하나는 1/글자수만큼 깎는다", () => {
    const s = scoreOcr("x", "12월 9일\n제출", "12월  9일 제줄", ["9일제출", "9일제줄"]);
    expect(s.chars).toBe(7);
    expect(s.distance).toBe(1);
    expect(s.accuracy).toBeCloseTo(6 / 7);
    expect(s.keys.map((k) => k.ok)).toEqual([false, true]);
  });
  it("전체 정확도는 편집 거리 합 ÷ 정답 글자 수 합이다(파일 평균이 아니다)", () => {
    const a = scoreOcr("a", "가나다라마바사아자차", "가나다라마바사아자", []); // 거리 1 / 10
    const b = scoreOcr("b", "가나", "다라", []); // 거리 2 / 2
    const total = summarizeOcr([a, b]);
    expect(total.chars).toBe(12);
    expect(total.distance).toBe(3);
    expect(total.accuracy).toBeCloseTo(1 - 3 / 12);
  });
  it("핵심 정보 일치 개수를 센다", () => {
    const total = summarizeOcr([scoreOcr("a", "a", "a", ["a", "b"])]);
    expect([total.keysOk, total.keysTotal]).toEqual([1, 2]);
  });
});

describe("diffSpan", () => {
  it("같으면 null, 다르면 틀린 부분 앞뒤를 돌려준다", () => {
    expect(diffSpan("같은 글", "같은 글")).toBeNull();
    expect(diffSpan("오전 10시에 회의", "오전 10시에 희의")).toEqual({ truth: "오전10시에회의", ocr: "오전10시에희의" });
  });
});
