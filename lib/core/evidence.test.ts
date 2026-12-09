import { describe, expect, it } from "vitest";
import { findEvidence } from "./evidence";

const raw = '제목은 "[이름] 문서 제출" 형식으로 작성합니다. 제출 이후 개발을 시작하지 않습니다.';
const slice = (quote: string, text = raw) => {
  const found = findEvidence(text, quote);
  return found && text.slice(found.start, found.end);
};

describe("findEvidence (FR-10)", () => {
  it("정확히 일치하면 그 위치를 돌려준다", () => {
    const quote = "제출 이후 개발을 시작하지 않습니다.";
    const start = raw.indexOf(quote);
    expect(findEvidence(raw, quote)).toEqual({ quote, start, end: start + quote.length });
  });

  it("공백만 달라도 원래 위치를 찾는다", () => {
    expect(slice("제출  이후\n개발을시작하지 않습니다.")).toBe("제출 이후 개발을 시작하지 않습니다");
  });

  it("따옴표 모양만 달라도 찾는다", () => {
    const found = findEvidence(raw, "“[이름] 문서 제출” 형식으로");
    expect(found).not.toBeNull();
    expect(raw.slice(found!.start, found!.end)).toContain('이름] 문서 제출" 형식으로');
    expect(found!.quote).toBe(raw.slice(found!.start, found!.end));
  });

  it("원문에 둥근 따옴표가 있고 인용이 곧은 따옴표여도 찾는다", () => {
    expect(slice("'AI 기획' 특강", "내일 ‘AI 기획’ 특강이 열려요")).toBe("AI 기획’ 특강");
  });

  it("문장부호 차이를 무시한다", () => {
    expect(slice("작성합니다! 제출 이후")).toBe("작성합니다. 제출 이후");
  });

  it("여러 번 나오면 첫 위치", () => {
    expect(findEvidence("제출. 제출.", "제출")?.start).toBe(0);
    expect(findEvidence("가 제 출 나 제 출", "제출")?.start).toBe(2);
  });

  it("이모지가 앞에 있어도 위치가 밀리지 않는다", () => {
    expect(slice("노트북 지참", "📢 안내 😀 노트북  지참")).toBe("노트북  지참");
  });

  it("원문에 없는 문장은 null", () => {
    expect(findEvidence(raw, "발표 자료를 준비합니다.")).toBeNull();
  });

  it("숫자 사이의 부호는 무시하지 않는다", () => {
    expect(findEvidence("참가비 15만 원", "참가비 1.5만 원")).toBeNull();
    expect(findEvidence("12:30까지", "1230까지")).toBeNull();
  });

  it.each(["", "   ", "...!"])("내용 없는 인용은 null: %j", (quote) => {
    expect(findEvidence(raw, quote)).toBeNull();
  });
});
