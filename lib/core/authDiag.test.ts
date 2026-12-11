import { describe, expect, it } from "vitest";
import {
  MAX_ENTRIES,
  appendEntry,
  buildAuthEntry,
  countSbCookies,
  formatEntry,
  isCookieLoss,
  parseEntries,
  safeCode,
  type DiagEntry,
} from "./authDiag";

const NOW = new Date("2026-12-11T00:51:03.000Z"); // 한국 시간 09:51:03

describe("countSbCookies", () => {
  it("sb- 로 시작하는 쿠키 이름만 센다(조각 포함)", () => {
    expect(countSbCookies("sb-x-auth-token.0=a; sb-x-auth-token.1=b; other=1; sb-y=2")).toBe(3);
  });
  it("비어 있거나 sb- 가 없으면 0", () => {
    expect(countSbCookies("")).toBe(0);
    expect(countSbCookies("a=1; b=2")).toBe(0);
  });
  it("이름 중간의 sb- 나 값에 든 sb- 는 세지 않는다", () => {
    expect(countSbCookies("x-sb-a=1; v=sb-b")).toBe(0);
  });
});

describe("safeCode", () => {
  it("영문 소문자·숫자·밑줄만 통과시키고 60자로 자른다", () => {
    expect(safeCode("refresh_token_already_used")).toBe("refresh_token_already_used");
    expect(safeCode("a".repeat(100))).toHaveLength(60);
  });
  it("토큰·이메일처럼 보일 수 있는 값이나 비문자열은 '-'로 바꾼다", () => {
    expect(safeCode("kim@example.com")).toBe("-");
    expect(safeCode("eyJhbGciOi.xxx.yyy")).toBe("-");
    expect(safeCode(undefined)).toBe("-");
    expect(safeCode(42)).toBe("-");
  });
});

describe("buildAuthEntry", () => {
  it("허용한 항목만 담는다: 세션·사용자 같은 낯선 항목은 버린다", () => {
    const entry = buildAuthEntry(
      {
        event: "TOKEN_REFRESHED",
        hasSession: true,
        cookies: 4,
        build: "abc1234-9fK2xQ",
        session: { access_token: "SECRET", user: { id: "u1", email: "kim@example.com" } },
        email: "kim@example.com",
      } as never,
      NOW,
    );
    const text = JSON.stringify(entry);
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("kim@example.com");
    expect(text).not.toContain("u1");
    expect(entry).toMatchObject({ kind: "auth_event", event: "TOKEN_REFRESHED", hasSession: true, cookies: 4, build: "abc1234-9fK2xQ", at: NOW.toISOString() });
  });

  it("SIGNED_OUT 이 아니면 userInitiated·refresh 를 넣지 않는다", () => {
    const entry = buildAuthEntry({ event: "SIGNED_IN", hasSession: true, cookies: 4, build: "b", userInitiated: false, refresh: { status: 400, code: "x", secondsBefore: 3 } }, NOW);
    expect(entry).not.toHaveProperty("userInitiated");
    expect(entry).not.toHaveProperty("refresh");
  });

  it("사용자가 누른 SIGNED_OUT 은 userInitiated true, 직전 갱신 결과는 넣지 않는다", () => {
    const entry = buildAuthEntry({ event: "SIGNED_OUT", hasSession: false, cookies: 0, build: "b", userInitiated: true, refresh: { status: 200, code: "ok", secondsBefore: 5 } }, NOW);
    expect(entry.userInitiated).toBe(true);
    expect(entry).not.toHaveProperty("refresh");
  });

  it("사용자가 누르지 않은 SIGNED_OUT 은 직전 갱신 결과(상태·코드)를 함께 남긴다", () => {
    const entry = buildAuthEntry({ event: "SIGNED_OUT", hasSession: false, cookies: 0, build: "b", userInitiated: false, refresh: { status: 400, code: "refresh_token_not_found", secondsBefore: 2 } }, NOW);
    expect(entry.userInitiated).toBe(false);
    expect(entry.refresh).toEqual({ status: 400, code: "refresh_token_not_found", secondsBefore: 2 });
  });

  it("직전 갱신 기록이 없는 SIGNED_OUT 은 refresh 를 비워 둔다", () => {
    const entry = buildAuthEntry({ event: "SIGNED_OUT", hasSession: false, cookies: 0, build: "b", userInitiated: false }, NOW);
    expect(entry.userInitiated).toBe(false);
    expect(entry.refresh).toBeUndefined();
  });

  it("이벤트 이름·빌드 id 에 이상한 글자가 있으면 걸러 낸다", () => {
    const entry = buildAuthEntry({ event: "X@y.com", hasSession: false, cookies: 0, build: "a b@c.com" }, NOW);
    expect(entry.event).toBe("-");
    expect(entry.build).toBe("-");
  });
});

describe("isCookieLoss", () => {
  it("직전 방문에는 쿠키가 있었는데 지금 0개면 true", () => {
    expect(isCookieLoss({ cookies: 4, at: "2026-12-11T00:21:00.000Z", build: "a" }, 0)).toBe(true);
  });
  it("직전 방문에도 0개였거나 기록이 없거나 지금 쿠키가 있으면 false", () => {
    expect(isCookieLoss({ cookies: 0, at: "x", build: "a" }, 0)).toBe(false);
    expect(isCookieLoss(null, 0)).toBe(false);
    expect(isCookieLoss({ cookies: 4, at: "x", build: "a" }, 4)).toBe(false);
  });
});

describe("appendEntry", () => {
  const make = (n: number): DiagEntry => buildAuthEntry({ event: `E${n}`, hasSession: true, cookies: n, build: "b" }, new Date(NOW.getTime() + n * 1000));
  it("최근 50건만 남기고 오래된 것부터 버린다", () => {
    let list: DiagEntry[] = [];
    for (let n = 0; n < MAX_ENTRIES + 7; n++) list = appendEntry(list, make(n));
    expect(list).toHaveLength(MAX_ENTRIES);
    expect(list[0].cookies).toBe(7);
    expect(list.at(-1)?.cookies).toBe(MAX_ENTRIES + 6);
  });
  it("원래 목록은 바꾸지 않는다", () => {
    const list = [make(1)];
    appendEntry(list, make(2));
    expect(list).toHaveLength(1);
  });
});

describe("parseEntries", () => {
  it("망가진 값이면 빈 목록", () => {
    expect(parseEntries(null)).toEqual([]);
    expect(parseEntries("{")).toEqual([]);
    expect(parseEntries(JSON.stringify({ a: 1 }))).toEqual([]);
  });
  it("모양이 맞지 않는 항목은 버리고 맞는 항목만 남긴다", () => {
    const good = buildAuthEntry({ event: "INITIAL_SESSION", hasSession: false, cookies: 0, build: "b" }, NOW);
    expect(parseEntries(JSON.stringify([good, { at: 1 }, "x"]))).toEqual([good]);
  });
  it("저장된 값에 낯선 항목(토큰 등)이 섞여 있어도 읽을 때 걸러 낸다", () => {
    const good = buildAuthEntry({ event: "INITIAL_SESSION", hasSession: false, cookies: 0, build: "b" }, NOW);
    const parsed = parseEntries(JSON.stringify([{ ...good, access_token: "SECRET" }]));
    expect(JSON.stringify(parsed)).not.toContain("SECRET");
  });
});

describe("formatEntry", () => {
  it("한국 시간으로 시각·이벤트·쿠키 수·빌드를 한 줄로 쓴다", () => {
    const entry = buildAuthEntry({ event: "TOKEN_REFRESHED", hasSession: true, cookies: 4, build: "abc1234-9fK2xQ" }, NOW);
    const line = formatEntry(entry);
    expect(line).toContain("2026-12-11 09:51:03");
    expect(line).toContain("TOKEN_REFRESHED");
    expect(line).toContain("쿠키 4");
    expect(line).toContain("abc1234-9fK2xQ");
  });
  it("사용자가 누르지 않은 로그아웃은 눈에 띄게 쓰고 갱신 결과를 보여 준다", () => {
    const entry = buildAuthEntry({ event: "SIGNED_OUT", hasSession: false, cookies: 0, build: "b", userInitiated: false, refresh: { status: 400, code: "refresh_token_not_found", secondsBefore: 2 } }, NOW);
    const line = formatEntry(entry);
    expect(line).toContain("사용자가 누르지 않음");
    expect(line).toContain("400");
    expect(line).toContain("refresh_token_not_found");
  });
  it("사용자가 누른 로그아웃은 그렇게 쓴다", () => {
    const entry = buildAuthEntry({ event: "SIGNED_OUT", hasSession: false, cookies: 0, build: "b", userInitiated: true }, NOW);
    expect(formatEntry(entry)).toContain("사용자가 누름");
  });
  it("쿠키가 사라진 채로 열린 기록은 직전 방문 정보를 쓴다", () => {
    const entry = buildAuthEntry({ kind: "page_load_cookies_lost", cookies: 0, build: "b2", prev: { cookies: 4, at: "2026-12-11T00:21:00.000Z", build: "b1" } }, NOW);
    const line = formatEntry(entry);
    expect(line).toContain("쿠키 사라짐");
    expect(line).toContain("4");
    expect(line).toContain("09:21:00");
    expect(line).toContain("b1");
  });
});
