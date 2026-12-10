import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { getOrCreateIcsToken, regenerateIcsToken } from "./calendarLink";

/** user_id가 키인 한 줄짜리 테이블을 흉내 낸 가짜 클라이언트 */
function fake(initial: string | null, opts: { insertFails?: boolean } = {}) {
  const state = { token: initial, inserts: 0 };
  const client = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.token ? { ics_token: state.token } : null, error: null }) }) }),
      insert: async (row: { ics_token: string }) => {
        state.inserts += 1;
        if (opts.insertFails) return { error: new Error("dup") };
        state.token = row.ics_token;
        return { error: null };
      },
      update: (patch: { ics_token: string }) => ({
        eq: () => ({
          select: async () => {
            if (!state.token) return { data: [], error: null };
            state.token = patch.ics_token;
            return { data: [{ user_id: "u1" }], error: null };
          },
        }),
      }),
    }),
  } as unknown as SupabaseClient;
  return { client, state };
}

describe("getOrCreateIcsToken", () => {
  it("있으면 그대로 돌려주고 새로 만들지 않는다", async () => {
    const { client, state } = fake("x".repeat(32));
    expect(await getOrCreateIcsToken(client, "u1")).toBe("x".repeat(32));
    expect(state.inserts).toBe(0);
  });
  it("없으면 32자 토큰을 만든다", async () => {
    const { client, state } = fake(null);
    const token = await getOrCreateIcsToken(client, "u1");
    expect(token).toMatch(/^[0-9A-Za-z]{32}$/);
    expect(state.inserts).toBe(1);
  });
  it("만들기에 실패하면 오류", async () => {
    const { client } = fake(null, { insertFails: true });
    await expect(getOrCreateIcsToken(client, "u1")).rejects.toThrow();
  });
});

describe("regenerateIcsToken", () => {
  it("이전과 다른 토큰으로 바꾼다", async () => {
    const { client, state } = fake("x".repeat(32));
    const next = await regenerateIcsToken(client, "u1");
    expect(next).not.toBe("x".repeat(32));
    expect(state.token).toBe(next);
  });
  it("행이 없으면 새로 넣는다", async () => {
    const { client, state } = fake(null);
    const next = await regenerateIcsToken(client, "u1");
    expect(state.token).toBe(next);
  });
});
