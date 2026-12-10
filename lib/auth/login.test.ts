import { describe, expect, it } from "vitest";
import { callbackUrl, initialOf, isValidEmail, loginResultMessage } from "./login";

describe("isValidEmail", () => {
  it.each([
    ["a@b.co", true],
    [" a@b.co ", true],
    ["a@b", false],
    ["a b@c.com", false],
    ["", false],
    ["@b.com", false],
  ])("%j → %s", (input, expected) => expect(isValidEmail(input)).toBe(expected));
});

describe("callbackUrl", () => {
  it("로그인 뒤 돌아올 같은 사이트 경로를 next로 싣는다", () => {
    expect(callbackUrl("http://localhost:3000", "/ask")).toBe(
      "http://localhost:3000/auth/callback?next=%2Fask",
    );
  });

  it("바깥 주소는 홈으로 바꾼다", () => {
    expect(callbackUrl("http://localhost:3000", "//evil.com")).toBe(
      "http://localhost:3000/auth/callback?next=%2F",
    );
  });
});

describe("loginResultMessage (FR-25 예외)", () => {
  it("만료는 다시 보내 드릴지 묻는다", () => {
    expect(loginResultMessage("expired")).toBe("링크가 만료됐어요. 다시 보내 드릴까요?");
  });
  it("취소는 데이터가 그대로라고 알린다", () => {
    expect(loginResultMessage("cancelled")).toBe("로그인을 취소했어요. 저장한 공지는 그대로예요");
  });
  it("실패와 알 수 없는 값", () => {
    expect(loginResultMessage("failed")).toBe("로그인하지 못했어요. 잠시 후 다시 시도해 주세요");
    expect(loginResultMessage("weird")).toBeNull();
    expect(loginResultMessage(null)).toBeNull();
  });
});

describe("initialOf", () => {
  it("이름이 있으면 이름 첫 글자, 없으면 이메일 첫 글자(대문자)", () => {
    expect(initialOf({ name: "재은", email: "a@b.com" })).toBe("재");
    expect(initialOf({ email: "kim@b.com" })).toBe("K");
    expect(initialOf({})).toBe("?");
  });
});
