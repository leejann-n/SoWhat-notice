import { describe, expect, it } from "vitest";
import { normalizeText } from "./normalize";

describe("normalizeText", () => {
  it("연속 공백·탭을 하나로 줄인다", () => {
    expect(normalizeText("제출   해\t\t주세요 　끝")).toBe("제출 해 주세요 끝");
  });

  it("3줄 이상 빈 줄은 2줄로 줄인다", () => {
    expect(normalizeText("가\n\n\n\n\n나")).toBe("가\n\n\n나");
  });

  it("2줄 이하 빈 줄은 그대로 둔다", () => {
    expect(normalizeText("가\n\n\n나\n\n다")).toBe("가\n\n\n나\n\n다");
  });

  it("공백만 있는 줄은 빈 줄로 보고, CRLF는 LF로 바꾼다", () => {
    expect(normalizeText("가 \r\n  \r\n\t\r\n \r\n나")).toBe("가\n\n\n나");
  });
});
