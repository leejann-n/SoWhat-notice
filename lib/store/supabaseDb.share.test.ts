import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { makeNotice } from "./fixtures";
import { createSupabaseDb } from "./supabaseDb";

// 배포에서 발견한 버그(FR-32): 공유를 켠 뒤 자동 저장이 낡은 캐시로 공지를 통째로 다시 써서 share_id를 지웠다.
// 공유 열(share_id, share_expires_at)은 /api/share만 바꾼다. 일반 저장은 절대 쓰지 않는다.
type Call = { table: string; op: string; payload?: unknown };

function fakeClient(calls: Call[]): SupabaseClient {
  const from = (table: string) => {
    const q: Record<string, unknown> = {};
    const chain = () => q;
    for (const name of ["select", "eq", "not", "lte", "lt", "order", "returns"]) q[name] = chain;
    q.maybeSingle = async () => ({ data: null, error: null });
    q.upsert = (payload: unknown) => {
      calls.push({ table, op: "upsert", payload });
      return Promise.resolve({ data: null, error: null });
    };
    q.update = (payload: unknown) => {
      calls.push({ table, op: "update", payload });
      return q;
    };
    q.delete = () => q;
    q.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

describe("공유 열은 일반 저장이 건드리지 않는다 (FR-32)", () => {
  it("putNotice의 upsert 본문에 share_id·share_expires_at이 없다", async () => {
    const calls: Call[] = [];
    const db = createSupabaseDb(fakeClient(calls), "u1");
    await db.putNotice(makeNotice("a", { shareId: "stale-or-missing", shareExpiresAt: "2027-01-01T00:00:00.000Z" }));
    const upsert = calls.find((c) => c.table === "notices" && c.op === "upsert");
    expect(upsert).toBeTruthy();
    expect(Object.keys(upsert!.payload as object)).not.toContain("share_id");
    expect(Object.keys(upsert!.payload as object)).not.toContain("share_expires_at");
  });

  it("patchNotice도 공유 열을 쓰지 않는다", async () => {
    const calls: Call[] = [];
    const db = createSupabaseDb(fakeClient(calls), "u1");
    await db.patchNotice("a", { title: "새 제목", shareId: undefined, shareExpiresAt: undefined }, "2026-12-10T00:00:00.000Z");
    const update = calls.find((c) => c.table === "notices" && c.op === "update");
    expect(Object.keys(update!.payload as object).sort()).toEqual(["title", "updated_at"]);
  });
});
