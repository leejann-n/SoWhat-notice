import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type SetAll = (list: { name: string; value: string; options?: Record<string, unknown> }[], headers?: Record<string, string>) => void;
let setAll: SetAll;
let authFetch: typeof fetch | undefined;
const getClaims = vi.fn();
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_u: string, _k: string, opts: { cookies: { setAll: SetAll }; global?: { fetch?: typeof fetch } }) => {
    setAll = opts.cookies.setAll;
    authFetch = opts.global?.fetch;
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

describe("proxy: 진단 로그 (로그인 풀림 조사)", () => {
  const logged = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.flat().join(" ");

  it("갱신 요청을 보낼 때 '갱신 시도', 성공이면 '갱신 성공'을 남기고 토큰은 남기지 않는다", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const real = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ access_token: "SECRET-AT", refresh_token: "SECRET-RT" }), { status: 200 }));
    await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token=abc" } }));
    await authFetch!("https://x.supabase.co/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: "SECRET-RT" }) });
    const out = logged(info);
    expect(out).toContain("갱신 시도");
    expect(out).toContain("갱신 성공");
    expect(out).not.toContain("SECRET");
    real.mockRestore();
    info.mockRestore();
  });

  it("갱신이 거절되면 '갱신 실패(코드)'를 남긴다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const real = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ code: "refresh_token_not_found", message: "Invalid Refresh Token: SECRET" }), { status: 400 }));
    await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token=abc" } }));
    await authFetch!("https://x.supabase.co/auth/v1/token?grant_type=refresh_token", { method: "POST" });
    const out = logged(warn);
    expect(out).toContain("갱신 실패");
    expect(out).toContain("refresh_token_not_found");
    expect(out).toContain("400");
    expect(out).not.toContain("SECRET");
    real.mockRestore();
    warn.mockRestore();
  });

  it("갱신과 상관없는 인증 요청은 로그에 남기지 않는다", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const real = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    await proxy(new NextRequest("https://app.example/"));
    await authFetch!("https://x.supabase.co/auth/v1/user");
    expect(logged(info)).not.toContain("갱신");
    real.mockRestore();
    info.mockRestore();
  });

  it("sb- 쿠키를 지우라는 응답(maxAge 0 또는 빈 값)을 내려 줄 때 '쿠키 삭제 응답'과 이름을 남긴다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getClaims.mockImplementation(async () => {
      setAll([{ name: "sb-x-auth-token.0", value: "", options: { maxAge: 0 } }, { name: "sb-x-auth-token.1", value: "", options: { maxAge: 0 } }], {});
      return { data: null, error: null };
    });
    await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token.0=a; sb-x-auth-token.1=b" } }));
    const out = logged(warn);
    expect(out).toContain("쿠키 삭제 응답");
    expect(out).toContain("sb-x-auth-token.0");
    expect(out).toContain("sb-x-auth-token.1");
    warn.mockRestore();
  });

  it("값을 새로 쓰는 응답은 삭제 로그를 남기지 않는다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getClaims.mockImplementation(async () => {
      setAll([{ name: "sb-x-auth-token", value: "new", options: { maxAge: 34560000 } }], {});
      return { data: null, error: null };
    });
    await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token=old" } }));
    expect(logged(warn)).not.toContain("쿠키 삭제 응답");
    warn.mockRestore();
  });

  it("로그인 쿠키가 있는데 오류도 사용자도 없으면(세션 모양 불량 등) '세션 없음'을 남긴다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getClaims.mockResolvedValue({ data: null, error: null });
    await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token=abc" } }));
    expect(logged(warn)).toContain("세션 없음");
    warn.mockRestore();
  });

  it("로그인 쿠키가 없는 게스트 요청은 아무것도 남기지 않는다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await proxy(new NextRequest("https://app.example/"));
    expect(warn).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
    warn.mockRestore();
    info.mockRestore();
  });
});

describe("proxy: 서버 [auth] 로그에 빌드(배포) id", () => {
  it("모든 [auth] 로그 줄 끝에 빌드 id를 붙인다", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "abc1234-9fK2xQ");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const real = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ code: "x" }), { status: 400 }));
    getClaims.mockImplementation(async () => {
      setAll([{ name: "sb-x-auth-token", value: "", options: { maxAge: 0 } }], {});
      return { data: null, error: { name: "AuthApiError", code: "refresh_token_not_found", status: 400, message: "m" } };
    });
    await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token=abc" } }));
    await authFetch!("https://x.supabase.co/auth/v1/token?grant_type=refresh_token", { method: "POST" });
    getClaims.mockResolvedValue({ data: null, error: null });
    await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token=abc" } }));
    const lines = [...warn.mock.calls, ...info.mock.calls].map((c) => c.join(" ")).filter((l) => l.startsWith("[auth]"));
    expect(lines.length).toBeGreaterThanOrEqual(5); // 갱신 시도·실패, 쿠키 삭제, 세션 갱신 실패, 세션 없음
    for (const line of lines) expect(line).toMatch(/ \[빌드 abc1234-9fK2xQ\]$/);
    real.mockRestore();
    warn.mockRestore();
    info.mockRestore();
    vi.unstubAllEnvs();
  });

  it("빌드 id가 없으면 local", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await proxy(new NextRequest("https://app.example/", { headers: { cookie: "sb-x-auth-token=abc" } }));
    expect(warn.mock.calls.map((c) => c.join(" ")).join("\n")).toContain("[빌드 local]");
    warn.mockRestore();
    vi.unstubAllEnvs();
  });
});
