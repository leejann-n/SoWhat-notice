// @vitest-environment node
import { describe, expect, it } from "vitest";
import { resolveHomeHint } from "./homeHint";

describe("resolveHomeHint: 홈 첫 화면 뼈대를 고르는 힌트 (D58)", () => {
  it("이 브라우저에 저장된 공지가 있으면 data (힌트보다 우선)", () => {
    expect(resolveHomeHint(null, '[{"id":"a"}]')).toBe("data");
    expect(resolveHomeHint("empty", '[{"id":"a"}]')).toBe("data");
  });
  it("저장된 공지가 없으면 마지막으로 본 힌트(회원은 공지가 클라우드에 있다)를 따른다", () => {
    expect(resolveHomeHint("data", null)).toBe("data");
    expect(resolveHomeHint("data", "[]")).toBe("data");
    expect(resolveHomeHint("empty", "[]")).toBe("empty");
  });
  it("아무 정보가 없거나 깨져 있으면 empty", () => {
    expect(resolveHomeHint(null, null)).toBe("empty");
    expect(resolveHomeHint("???", "not json")).toBe("empty");
    expect(resolveHomeHint(null, '{"a":1}')).toBe("empty");
  });
});
