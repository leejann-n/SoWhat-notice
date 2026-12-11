// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function redirects() {
  const config = (await import("../../next.config")).default;
  return config.redirects!();
}

describe("next.config redirects (D52)", () => {
  it("Supabase 주소에서 ref를 뽑아 로그인 쿠키 이름을 만들고, 첫 방문만 /welcome으로 보낸다", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd1234.supabase.co");
    expect(await redirects()).toEqual([
      {
        source: "/",
        destination: "/welcome",
        permanent: false,
        missing: [
          { type: "cookie", key: "sw_seen" },
          { type: "cookie", key: "sb-abcd1234-auth-token" },
          { type: "cookie", key: "sb-abcd1234-auth-token.0" },
        ],
      },
    ]);
  });

  it("쿠키 이름을 코드에 박아 두지 않는다(주소가 바뀌면 이름도 바뀐다)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54399");
    const [rule] = (await redirects()) as { missing: { key: string }[] }[];
    expect(rule.missing.map((m) => m.key)).toContain("sb-localhost-auth-token");
    expect(rule.missing.map((m) => m.key)).not.toContain("sb-abcd1234-auth-token");
  });
});
