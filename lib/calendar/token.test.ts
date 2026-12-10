import { describe, expect, it } from "vitest";
import { feedPath, httpsFeedUrl, makeIcsToken, parseFeedToken, webcalUrl } from "./token";

describe("makeIcsToken", () => {
  it("영숫자 32자이고 매번 다르다", () => {
    const a = makeIcsToken();
    expect(a).toMatch(/^[0-9A-Za-z]{32}$/);
    expect(makeIcsToken()).not.toBe(a);
  });
});

describe("parseFeedToken", () => {
  const token = "a".repeat(32);
  it(".ics가 붙어도 안 붙어도 토큰을 꺼낸다", () => {
    expect(parseFeedToken(`${token}.ics`)).toBe(token);
    expect(parseFeedToken(token)).toBe(token);
  });
  it("길이·문자가 다르면 null", () => {
    expect(parseFeedToken("short.ics")).toBeNull();
    expect(parseFeedToken(`${token}x.ics`)).toBeNull();
    expect(parseFeedToken(`${"a".repeat(31)}-.ics`)).toBeNull();
    expect(parseFeedToken("%E0%A4%A")).toBeNull();
    expect(parseFeedToken("")).toBeNull();
  });
});

describe("주소", () => {
  const token = "b".repeat(32);
  it("webcal·https 주소", () => {
    expect(feedPath(token)).toBe(`/cal/${token}.ics`);
    expect(webcalUrl("https://sowhat-notice.vercel.app", token)).toBe(`webcal://sowhat-notice.vercel.app/cal/${token}.ics`);
    expect(webcalUrl("http://localhost:3000", token)).toBe(`webcal://localhost:3000/cal/${token}.ics`);
    expect(httpsFeedUrl("https://x.app", token)).toBe(`https://x.app/cal/${token}.ics`);
  });
});
