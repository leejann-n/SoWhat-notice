import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptToken } from "@/lib/server/crypto";
import { disconnectUser } from "./disconnect";

let link: Record<string, unknown> | null;
let patch: Record<string, unknown> | null;
const admin = {
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: link, error: null }) }) }),
    update: (value: Record<string, unknown>) => ({
      eq: async () => {
        patch = value;
        return { error: null };
      },
    }),
  }),
} as unknown as SupabaseClient;

const calls: string[] = [];
const fetcher = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = new URL(String(input));
  calls.push(`${init.method ?? "GET"} ${url.hostname}${url.pathname}`);
  return new Response(JSON.stringify({ access_token: "at" }), { status: 200 });
}) as typeof fetch;
const deps = { admin, clientId: "c", clientSecret: "s", fetcher };

beforeEach(() => {
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  calls.length = 0;
  patch = null;
  link = { google_refresh_token: encryptToken("rt"), google_calendar_id: "cal1" };
});

describe("disconnectUser (FR-30)", () => {
  it("캘린더도 지우기를 고르면 캘린더를 지우고 권한을 철회하고 저장값을 비운다", async () => {
    expect(await disconnectUser("u1", { deleteCalendar: true }, deps)).toEqual({ calendarDeleted: true });
    expect(calls).toEqual(["POST oauth2.googleapis.com/token", "DELETE www.googleapis.com/calendar/v3/calendars/cal1", "POST oauth2.googleapis.com/revoke"]);
    expect(patch).toMatchObject({ google_refresh_token: null, google_calendar_id: null, sync_state: "idle", last_synced_count: 0 });
  });
  it("캘린더를 남기고 해제해도 캘린더 id는 기억해 둔다(다시 연결할 때 같은 캘린더를 쓰도록)", async () => {
    await disconnectUser("u1", { deleteCalendar: false }, deps);
    expect(patch).toMatchObject({ google_refresh_token: null, sync_state: "idle" });
    expect(patch).not.toHaveProperty("google_calendar_id");
  });
  it("캘린더를 실제로 지웠을 때만 id도 비운다", async () => {
    await disconnectUser("u1", { deleteCalendar: true }, deps);
    expect(patch).toMatchObject({ google_calendar_id: null });
  });
  it("캘린더 삭제를 골랐지만 구글에서 실패하면 캘린더가 남아 있으니 id를 기억한다", async () => {
    const failing = vi.fn().mockRejectedValue(new Error("down")) as unknown as typeof fetch;
    await disconnectUser("u1", { deleteCalendar: true }, { ...deps, fetcher: failing });
    expect(patch).not.toHaveProperty("google_calendar_id");
  });
  it("캘린더를 남기면 일정은 건드리지 않고 권한만 철회한다", async () => {
    expect(await disconnectUser("u1", { deleteCalendar: false }, deps)).toEqual({ calendarDeleted: false });
    expect(calls).toEqual(["POST oauth2.googleapis.com/revoke"]);
    expect(patch).toMatchObject({ google_refresh_token: null });
  });
  it("구글 호출이 실패해도 저장한 토큰은 비운다", async () => {
    const failing = vi.fn().mockRejectedValue(new Error("network")) as unknown as typeof fetch;
    expect(await disconnectUser("u1", { deleteCalendar: true }, { ...deps, fetcher: failing })).toEqual({ calendarDeleted: false });
    expect(patch).toMatchObject({ google_refresh_token: null });
  });
  it("키가 바뀌어 토큰을 풀 수 없어도 저장값은 비운다", async () => {
    process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    await disconnectUser("u1", { deleteCalendar: true }, deps);
    expect(calls).toEqual([]);
    expect(patch).toMatchObject({ google_refresh_token: null });
  });
  it("연결한 적 없으면 아무 호출도 하지 않는다", async () => {
    link = null;
    await disconnectUser("u1", { deleteCalendar: true }, deps);
    expect(calls).toEqual([]);
  });
});
