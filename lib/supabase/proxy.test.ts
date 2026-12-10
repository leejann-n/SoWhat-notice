import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SetAll = (list: { name: string; value: string; options?: Record<string, unknown> }[], headers?: Record<string, string>) => void;
let setAll: SetAll;
const getClaims = vi.fn();
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_u: string, _k: string, opts: { cookies: { setAll: SetAll } }) => {
    setAll = opts.cookies.setAll;
    return { auth: { getClaims } };
  },
}));

import { proxy } from "../../proxy";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  getClaims.mockResolvedValue({ data: null, error: null });
});

describe("proxy: 로그인 세션 갱신", () => {
  it("갱신된 토큰을 쿠키로 내려 주고 옵션(maxAge·path·sameSite)을 그대로 쓴다", async () => {
    getClaims.mockImplementation(async () => {
      setAll([{ name: "sb-x-auth-token", value: "new", options: { maxAge: 34560000, path: "/", sameSite: "lax" } }], {});
      return { data: null, error: null };
    });
    const response = await proxy(new NextRequest("https://app.example/"));
    const cookie = response.cookies.get("sb-x-auth-token");
    expect(cookie?.value).toBe("new");
    expect(cookie?.maxAge).toBe(34560000);
    expect(cookie?.path).toBe("/");
    expect(cookie?.sameSite).toBe("lax");
  });

  it("라이브러리가 주는 캐시 금지 헤더를 응답에 붙인다(갱신 쿠키가 담긴 응답이 CDN에 캐시되지 않게)", async () => {
    getClaims.mockImplementation(async () => {
      setAll([{ name: "sb-x-auth-token", value: "new", options: {} }], {
        "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
        Expires: "0",
        Pragma: "no-cache",
      });
      return { data: null, error: null };
    });
    const response = await proxy(new NextRequest("https://app.example/"));
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });

  it("갱신에 실패해도 요청은 막지 않고, 원인 코드만 로그에 남긴다(토큰은 남기지 않는다)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getClaims.mockResolvedValue({ data: null, error: { name: "AuthApiError", code: "refresh_token_already_used", status: 400, message: "secret-token-abc" } });
    const response = await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token=abc" } }));
    expect(response.status).toBe(200);
    const logged = warn.mock.calls.flat().join(" ");
    expect(logged).toContain("refresh_token_already_used");
    expect(logged).not.toContain("secret-token-abc");
    warn.mockRestore();
  });

  it("로그인 쿠키가 없는 방문자의 '세션 없음'은 로그로 남기지 않는다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getClaims.mockResolvedValue({ data: null, error: { name: "AuthSessionMissingError", message: "Auth session missing!" } });
    await proxy(new NextRequest("https://app.example/"));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("키가 없으면 그냥 통과한다(게스트 모드)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const response = await proxy(new NextRequest("https://app.example/"));
    expect(response.status).toBe(200);
    expect(getClaims).not.toHaveBeenCalled();
  });
});
