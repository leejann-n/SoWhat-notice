import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rateLimit";

describe("createRateLimiter (FR-05)", () => {
  it("분당 5회까지, 6번째는 남은 초를 준다. 1분이 지나면 다시 된다", () => {
    const check = createRateLimiter();
    for (let i = 0; i < 5; i++) expect(check("a", i * 1000)).toBe(0);
    expect(check("a", 10_000)).toBe(50);
    expect(check("b", 10_000)).toBe(0);
    expect(check("a", 60_000)).toBe(0);
  });

  it("하루 50회까지", () => {
    const check = createRateLimiter();
    for (let i = 0; i < 50; i++) expect(check("a", i * 60_000)).toBe(0);
    expect(check("a", 50 * 60_000)).toBe((24 * 60 - 50) * 60);
    expect(check("a", 24 * 60 * 60_000)).toBe(0);
  });

  it("거절된 요청은 세지 않는다", () => {
    const check = createRateLimiter();
    for (let i = 0; i < 5; i++) check("a", 0);
    for (let i = 0; i < 100; i++) check("a", 30_000);
    expect(check("a", 60_000)).toBe(0);
  });
});
