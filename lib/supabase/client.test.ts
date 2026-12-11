import { describe, expect, it, vi } from "vitest";

const createBrowserClient = vi.fn(() => ({ auth: {} }));
vi.mock("@supabase/ssr", () => ({ createBrowserClient }));

describe("getBrowserClient", () => {
  it("갱신 요청의 결과를 진단 기록에 남기도록 diagFetch를 fetch로 쓴다", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const { getBrowserClient } = await import("./client");
    const { diagFetch } = await import("@/lib/client/authDiag");
    getBrowserClient();
    expect(createBrowserClient).toHaveBeenCalledWith("https://x.supabase.co", "anon", { global: { fetch: diagFetch } });
    vi.unstubAllEnvs();
  });
});
