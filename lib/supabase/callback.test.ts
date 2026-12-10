import { describe, expect, it } from "vitest";
import { classifyAuthError, safeNextPath } from "./callback";

describe("safeNextPath", () => {
  it.each([
    [null, "/"],
    ["", "/"],
    ["/settings", "/settings"],
    ["/notice/abc?x=1", "/notice/abc?x=1"],
    ["//evil.com", "/"],
    ["https://evil.com", "/"],
    ["/\\evil.com", "/"],
    ["settings", "/"],
  ])("%s → %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});

describe("classifyAuthError (FR-25 예외)", () => {
  it("만료된 매직 링크는 expired", () => {
    expect(classifyAuthError({ error: "access_denied", error_code: "otp_expired" })).toBe("expired");
  });

  it("구글 로그인 취소는 cancelled", () => {
    expect(classifyAuthError({ error: "access_denied", error_description: "user denied" })).toBe(
      "cancelled",
    );
  });

  it("오류가 없으면 null", () => {
    expect(classifyAuthError({})).toBeNull();
  });

  it("그 밖의 오류는 failed", () => {
    expect(classifyAuthError({ error: "server_error" })).toBe("failed");
  });
});
