import { beforeEach, describe, expect, it, vi } from "vitest";
import { getLocalRepository } from "@/lib/store";
import { makeNotice } from "@/lib/store/fixtures";
import { markWelcomeSeen, shouldSkipWelcome } from "./welcomeSeen";

const clearCookies = () => document.cookie.split(";").forEach((c) => (document.cookie = `${c.split("=")[0].trim()}=; max-age=0; path=/`));

beforeEach(() => {
  localStorage.clear();
  clearCookies();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd1234.supabase.co");
});

describe("markWelcomeSeen", () => {
  it("sw_seen 쿠키를 오래 가게(약 400일), 모든 경로에서 보이게 심는다", () => {
    const set = vi.spyOn(document, "cookie", "set");
    markWelcomeSeen();
    const written = String(set.mock.calls[0][0]);
    expect(written).toMatch(/^sw_seen=1;/);
    expect(written).toContain("path=/");
    expect(written).toMatch(/max-age=3456\d{4}/);
    expect(written.toLowerCase()).toContain("samesite=lax");
    expect(document.cookie).toContain("sw_seen=1");
    set.mockRestore();
  });
});

describe("shouldSkipWelcome", () => {
  it("처음 온 비로그인 사용자(공지 없음·로그인 쿠키 없음)는 소개를 본다", async () => {
    expect(await shouldSkipWelcome()).toBe(false);
  });
  it("로그인 쿠키가 있으면 건너뛴다(조각 이름도)", async () => {
    document.cookie = "sb-abcd1234-auth-token.0=x; path=/";
    expect(await shouldSkipWelcome()).toBe(true);
  });
  it("이 브라우저에 저장된 공지가 있으면(이미 추가해 봤으면) 건너뛴다", async () => {
    await getLocalRepository().save(makeNotice("a"));
    expect(await shouldSkipWelcome()).toBe(true);
  });
  it("저장소를 못 읽으면 소개를 보여 준다(건너뛰지 않는다)", async () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(await shouldSkipWelcome()).toBe(false);
    get.mockRestore();
  });
});
