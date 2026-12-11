import { describe, expect, it } from "vitest";
import { WELCOME_COOKIE, hasLoginCookie, supabaseAuthCookieNames, welcomeRedirects } from "./welcome";

describe("supabaseAuthCookieNames", () => {
  it("Supabase 주소의 ref(첫 마디)로 로그인 쿠키 이름과 첫 조각 이름을 만든다", () => {
    expect(supabaseAuthCookieNames("https://abcd1234.supabase.co")).toEqual(["sb-abcd1234-auth-token", "sb-abcd1234-auth-token.0"]);
  });
  it("로컬 주소도 같은 규칙(@supabase/ssr 기본 이름)", () => {
    expect(supabaseAuthCookieNames("http://localhost:54399")).toEqual(["sb-localhost-auth-token", "sb-localhost-auth-token.0"]);
  });
  it("주소가 없거나 잘못되면 빈 목록", () => {
    expect(supabaseAuthCookieNames(undefined)).toEqual([]);
    expect(supabaseAuthCookieNames("")).toEqual([]);
    expect(supabaseAuthCookieNames("not a url")).toEqual([]);
  });
});

describe("welcomeRedirects", () => {
  it("'/'를 /welcome으로 임시(307) 이동시키되, sw_seen과 로그인 쿠키가 모두 없을 때만", () => {
    const [rule] = welcomeRedirects("https://abcd1234.supabase.co");
    expect(rule).toMatchObject({ source: "/", destination: "/welcome", permanent: false });
    expect(rule.missing).toEqual([
      { type: "cookie", key: WELCOME_COOKIE },
      { type: "cookie", key: "sb-abcd1234-auth-token" },
      { type: "cookie", key: "sb-abcd1234-auth-token.0" },
    ]);
    expect(rule.has).toBeUndefined();
  });
  it("Supabase 설정이 없으면 sw_seen만 본다", () => {
    expect(welcomeRedirects(undefined)[0].missing).toEqual([{ type: "cookie", key: WELCOME_COOKIE }]);
  });
  it("규칙은 하나뿐이다(다른 경로는 건드리지 않는다)", () => {
    expect(welcomeRedirects("https://a.supabase.co")).toHaveLength(1);
  });
});

describe("hasLoginCookie", () => {
  const names = supabaseAuthCookieNames("https://abcd1234.supabase.co");
  it("로그인 쿠키(전체 또는 첫 조각)가 있으면 true", () => {
    expect(hasLoginCookie("a=1; sb-abcd1234-auth-token=base64-x", names)).toBe(true);
    expect(hasLoginCookie("sb-abcd1234-auth-token.0=x; sb-abcd1234-auth-token.1=y", names)).toBe(true);
  });
  it("없거나 다른 프로젝트의 쿠키면 false", () => {
    expect(hasLoginCookie("", names)).toBe(false);
    expect(hasLoginCookie("sb-other-auth-token=x; sw_seen=1", names)).toBe(false);
    expect(hasLoginCookie("sb-abcd1234-auth-token=x", [])).toBe(false);
  });
});
