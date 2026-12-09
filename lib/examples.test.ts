// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXAMPLE_B } from "./examples";

describe("예시 B (특강 공지)", () => {
  it("PRD 부록의 원문과 글자까지 같다", () => {
    const prd = readFileSync("docs/PRD.md", "utf8").replace(/\r\n/g, "\n");
    const section = prd.slice(prd.indexOf("#### 예시 B"));
    const block = section.match(/```text\n([\s\S]*?)\n```/)![1];
    expect(EXAMPLE_B).toBe(block);
  });

  it("구글폼 링크와 상대 날짜가 들어 있다", () => {
    expect(EXAMPLE_B).toContain("https://forms.gle/sowhat-demo");
    for (const phrase of ["내일 오후 7시", "오늘 밤 11시", "다음 주 금요일"]) {
      expect(EXAMPLE_B).toContain(phrase);
    }
  });
});
