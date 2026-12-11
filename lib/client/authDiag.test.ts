import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LAST_KEY,
  LOG_KEY,
  clearLastRefresh,
  diagFetch,
  diagText,
  markUserSignOut,
  readDiag,
  recordAuthEvent,
  startAuthDiagnostics,
} from "./authDiag";

const clearCookies = () => document.cookie.split(";").forEach((c) => (document.cookie = `${c.split("=")[0].trim()}=; max-age=0; path=/`));
const setCookies = (n: number) => Array.from({ length: n }, (_, i) => (document.cookie = `sb-x-auth-token.${i}=v${i}; path=/`));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T00:51:00.000Z"));
  vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "abc1234-9fK2xQ");
  localStorage.clear();
  clearLastRefresh();
  clearCookies();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("recordAuthEvent", () => {
  it("이벤트 이름·세션 유무·그 순간의 sb- 쿠키 수·빌드 id를 시각과 함께 남긴다", () => {
    setCookies(4);
    recordAuthEvent("INITIAL_SESSION", true);
    setCookies(0);
    recordAuthEvent("TOKEN_REFRESHED", true);
    const [first, second] = readDiag();
    expect(first).toMatchObject({ event: "INITIAL_SESSION", hasSession: true, cookies: 4, build: "abc1234-9fK2xQ", at: "2026-12-11T00:51:00.000Z" });
    expect(second.event).toBe("TOKEN_REFRESHED");
  });

  it("빌드 id가 없으면 local", () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "");
    recordAuthEvent("SIGNED_IN", true);
    expect(readDiag()[0].build).toBe("local");
  });

  it("최근 50건만 저장한다", () => {
    for (let i = 0; i < 60; i++) recordAuthEvent("TOKEN_REFRESHED", true);
    expect(JSON.parse(localStorage.getItem(LOG_KEY)!)).toHaveLength(50);
  });

  it("저장된 글에 토큰·이메일·사용자 id가 없다", () => {
    document.cookie = "sb-x-auth-token=SECRET-TOKEN; path=/";
    recordAuthEvent("SIGNED_IN", true);
    recordAuthEvent("SIGNED_OUT", false);
    const stored = localStorage.getItem(LOG_KEY)! + (localStorage.getItem(LAST_KEY) ?? "");
    expect(stored).not.toContain("SECRET-TOKEN");
    expect(stored).not.toMatch(/@|email|token/i);
  });

  it("localStorage가 막혀 있어도 던지지 않는다", () => {
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => recordAuthEvent("SIGNED_IN", true)).not.toThrow();
    set.mockRestore();
  });

  it("기록마다 지금의 쿠키 수를 '마지막으로 본 값'으로도 기억한다", () => {
    setCookies(4);
    recordAuthEvent("INITIAL_SESSION", true);
    expect(JSON.parse(localStorage.getItem(LAST_KEY)!)).toMatchObject({ cookies: 4, build: "abc1234-9fK2xQ" });
  });
});

describe("SIGNED_OUT 구분", () => {
  it("[로그아웃]을 누른 직후의 SIGNED_OUT은 사용자가 누른 것으로 남기고 갱신 결과는 넣지 않는다", () => {
    markUserSignOut("button");
    recordAuthEvent("SIGNED_OUT", false);
    const entry = readDiag()[0];
    expect(entry.userInitiated).toBe(true);
    expect(entry.refresh).toBeUndefined();
  });

  it("누르지 않았는데 온 SIGNED_OUT은 userInitiated false", () => {
    recordAuthEvent("SIGNED_OUT", false);
    expect(readDiag()[0].userInitiated).toBe(false);
  });

  it("표시는 15초 동안만 유효하다(오래전 클릭이 나중 로그아웃을 가리지 않게)", () => {
    markUserSignOut("button");
    vi.setSystemTime(new Date("2026-12-11T00:51:16.000Z"));
    recordAuthEvent("SIGNED_OUT", false);
    expect(readDiag()[0].userInitiated).toBe(false);
  });

  it("다른 탭에서 누른 로그아웃도 같은 브라우저라면 사용자가 누른 것으로 본다", () => {
    markUserSignOut("button"); // localStorage를 거친다
    recordAuthEvent("SIGNED_OUT", false);
    expect(readDiag()[0].userInitiated).toBe(true);
  });

  it("누르지 않은 SIGNED_OUT에는 직전 갱신 요청의 HTTP 상태와 오류 코드가 붙는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "refresh_token_not_found", message: "Invalid Refresh Token: SECRET" }), { status: 400 })));
    await diagFetch("https://x.supabase.co/auth/v1/token?grant_type=refresh_token", { method: "POST" });
    vi.setSystemTime(new Date("2026-12-11T00:51:03.000Z"));
    recordAuthEvent("SIGNED_OUT", false);
    const entry = readDiag()[0];
    expect(entry.userInitiated).toBe(false);
    expect(entry.refresh).toEqual({ status: 400, code: "refresh_token_not_found", secondsBefore: 3 });
    expect(localStorage.getItem(LOG_KEY)).not.toContain("SECRET");
  });

  it("갱신 요청이 네트워크 오류로 끝났으면 status null, 코드 network_error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(diagFetch("https://x.supabase.co/auth/v1/token?grant_type=refresh_token")).rejects.toThrow("Failed to fetch");
    recordAuthEvent("SIGNED_OUT", false);
    expect(readDiag()[0].refresh).toMatchObject({ status: null, code: "network_error" });
  });
});

describe("diagFetch", () => {
  it("갱신과 상관없는 요청은 그대로 통과시키고 기록하지 않는다", async () => {
    const real = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", real);
    const res = await diagFetch("https://x.supabase.co/rest/v1/notices");
    expect(res.status).toBe(200);
    recordAuthEvent("SIGNED_OUT", false);
    expect(readDiag()[0].refresh).toBeUndefined();
  });

  it("성공한 갱신 응답은 본문을 건드리지 않고 그대로 돌려준다(본문은 호출한 쪽이 읽는다)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: "SECRET" }), { status: 200 })));
    const res = await diagFetch("https://x.supabase.co/auth/v1/token?grant_type=refresh_token", { method: "POST" });
    expect(await res.json()).toEqual({ access_token: "SECRET" });
    recordAuthEvent("SIGNED_OUT", false);
    const text = localStorage.getItem(LOG_KEY)!;
    expect(text).not.toContain("SECRET");
    expect(readDiag()[0].refresh).toMatchObject({ status: 200, code: "ok" });
  });
});

describe("startAuthDiagnostics: 페이지를 열 때", () => {
  it("직전 방문에는 쿠키가 있었는데 지금 0개면 '쿠키 사라짐'을 남긴다(직전 방문 시각·쿠키 수·빌드 포함)", () => {
    localStorage.setItem(LAST_KEY, JSON.stringify({ cookies: 4, at: "2026-12-11T00:21:00.000Z", build: "old1234-aaaaaa" }));
    const stop = startAuthDiagnostics();
    const [entry] = readDiag();
    expect(entry).toMatchObject({ kind: "page_load_cookies_lost", cookies: 0, build: "abc1234-9fK2xQ", prev: { cookies: 4, at: "2026-12-11T00:21:00.000Z", build: "old1234-aaaaaa" } });
    stop();
  });

  it("한 번 남기면 같은 사실을 다시 남기지 않는다", () => {
    localStorage.setItem(LAST_KEY, JSON.stringify({ cookies: 4, at: "2026-12-11T00:21:00.000Z", build: "old1234-aaaaaa" }));
    startAuthDiagnostics()();
    startAuthDiagnostics()();
    expect(readDiag().filter((e) => e.kind === "page_load_cookies_lost")).toHaveLength(1);
  });

  it("쿠키가 그대로 있거나, 원래 없었거나, 기록이 없으면 아무것도 남기지 않는다", () => {
    setCookies(4);
    localStorage.setItem(LAST_KEY, JSON.stringify({ cookies: 4, at: "2026-12-11T00:21:00.000Z", build: "b" }));
    startAuthDiagnostics()();
    clearCookies();
    startAuthDiagnostics()(); // 이제 last=4, 지금 0 → 남긴다(아래 개수에서 제외)
    const lost = readDiag().filter((e) => e.kind === "page_load_cookies_lost").length;
    expect(lost).toBe(1);
    localStorage.clear();
    startAuthDiagnostics()();
    expect(readDiag()).toEqual([]);
  });

  it("[로그아웃]으로 쿠키가 0개가 된 뒤의 다음 방문은 '사라짐'이 아니다", () => {
    setCookies(4);
    recordAuthEvent("INITIAL_SESSION", true);
    markUserSignOut("button");
    clearCookies();
    recordAuthEvent("SIGNED_OUT", false);
    startAuthDiagnostics()();
    expect(readDiag().some((e) => e.kind === "page_load_cookies_lost")).toBe(false);
  });

  it("페이지를 숨길 때(visibilitychange hidden) 지금의 쿠키 수를 기억한다", () => {
    setCookies(4);
    const stop = startAuthDiagnostics();
    clearCookies();
    setCookies(2);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(JSON.parse(localStorage.getItem(LAST_KEY)!).cookies).toBe(2);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    stop();
  });
});

describe("diagText", () => {
  it("기록을 줄마다 한 건씩, 없으면 안내 문구", () => {
    expect(diagText()).toBe("");
    recordAuthEvent("INITIAL_SESSION", true);
    recordAuthEvent("SIGNED_OUT", false);
    const lines = diagText().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("INITIAL_SESSION");
    expect(lines[1]).toContain("사용자가 누르지 않음");
  });
});
