import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { encryptToken } from "@/lib/server/crypto";
import { eventIdFor, syncUser } from "./sync";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let updates: { table: string; patch: Row; userId: unknown }[];

function fakeAdmin(): SupabaseClient {
  const from = (table: string) => {
    let rows = tables[table] ?? [];
    const q = {
      select: () => q,
      eq: (col: string, val: unknown) => {
        rows = rows.filter((r) => r[col] === val);
        return q;
      },
      order: () => q,
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      update: (patch: Row) => ({
        eq: async (_col: string, userId: unknown) => {
          updates.push({ table, patch, userId });
          Object.assign(tables[table].find((r) => r.user_id === userId) ?? {}, patch);
          return { error: null };
        },
      }),
      then: (resolve: (v: unknown) => void) => resolve({ data: rows, error: null }),
    };
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

/** 구글 서버를 흉내 낸다: 캘린더 하나, 일정 목록, 호출 기록 */
function fakeGoogle(opts: { revoked?: boolean; calendarGone?: boolean; failCreates?: boolean } = {}) {
  const events = new Map<string, { id: string; extendedProperties: { private: { fp: string } }; summary: string }>();
  const calls: string[] = [];
  const state = { calendarCreated: 0, calendarGone: opts.calendarGone ?? false };
  const fetcher = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    calls.push(`${method} ${url.pathname}`);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (url.hostname === "oauth2.googleapis.com") {
      return opts.revoked ? json({ error: "invalid_grant" }, 400) : json({ access_token: "at" });
    }
    if (method === "POST" && url.pathname === "/calendar/v3/calendars") {
      state.calendarCreated += 1;
      state.calendarGone = false;
      return json({ id: "newcal" });
    }
    if (state.calendarGone) return json({ error: { errors: [{ reason: "notFound" }] } }, 404);
    if (method === "GET") return json({ items: [...events.values()] });
    const body = init.body ? (JSON.parse(String(init.body)) as { id: string; summary: string; extendedProperties: { private: { fp: string } } }) : null;
    if (opts.failCreates && method === "POST") return json({ error: { errors: [{ reason: "backendError" }] } }, 500);
    if (method === "POST" && body) events.set(body.id, body);
    if (method === "PUT" && body) events.set(body.id, body);
    if (method === "DELETE") events.delete(url.pathname.split("/").pop()!);
    return json({});
  }) as typeof fetch;
  return { fetcher, events, calls, state };
}

const deps = (fetcher: typeof fetch) => ({ admin: fakeAdmin(), appOrigin: "https://app.test", clientId: "c", clientSecret: "s", fetcher });
const item = (userId: string, id: string, date: string, extra: Row = {}) => ({
  notice_id: `n-${userId}`, id, user_id: userId, position: 0, type: "deadline", text: `마감 ${id}`, detail: null,
  due_date: date, due_time: "18:00:00", due_raw: null, evidence: null, needs_review: false, review_reasons: [],
  origin: "ai", done: false, gcal_event_id: null, memo: { links: [], facts: [] }, ...extra,
});

beforeEach(() => {
  process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  updates = [];
  tables = {
    calendar_links: [
      { user_id: "u1", google_refresh_token: encryptToken("rt"), google_calendar_id: "cal1", reminders: ["30m"] },
      { user_id: "u2", google_refresh_token: null, google_calendar_id: null, reminders: [] },
    ],
    notices: [{ id: "n-u1", user_id: "u1", title: "내 공지" }, { id: "n-u2", user_id: "u2", title: "남의 공지" }],
    items: [item("u1", "a", "2026-12-20"), item("u1", "b", "2026-12-21"), item("u2", "z", "2026-12-22")],
  };
});

describe("eventIdFor", () => {
  it("구글이 허용하는 글자(a-v, 0-9)만 쓰고 항상 같다", () => {
    const id = eventIdFor("u1", "a");
    expect(id).toMatch(/^[a-v0-9]{5,}$/);
    expect(eventIdFor("u1", "a")).toBe(id);
    expect(eventIdFor("u2", "a")).not.toBe(id);
  });
});

describe("syncUser (FR-30)", () => {
  it("연결하지 않은 사용자는 아무 것도 하지 않는다", async () => {
    const g = fakeGoogle();
    expect(await syncUser("u2", deps(g.fetcher))).toEqual({ status: "not_connected" });
    expect(g.calls).toEqual([]);
  });

  it("처음에는 본인의 마감만 일정으로 만든다", async () => {
    const g = fakeGoogle();
    const result = await syncUser("u1", deps(g.fetcher));
    expect(result).toEqual({ status: "ok", count: 2, created: 2, updated: 0, removed: 0 });
    expect([...g.events.keys()].sort()).toEqual([eventIdFor("u1", "a"), eventIdFor("u1", "b")].sort());
    expect(JSON.stringify([...g.events.values()])).not.toContain("남의 공지");
    expect(tables.calendar_links[0]).toMatchObject({ sync_state: "ok", last_synced_count: 2 });
  });

  it("바뀐 것만 고친다: 두 번째 호출은 아무것도 보내지 않는다", async () => {
    const g = fakeGoogle();
    await syncUser("u1", deps(g.fetcher));
    g.calls.length = 0;
    expect(await syncUser("u1", deps(g.fetcher))).toMatchObject({ status: "ok", created: 0, updated: 0, removed: 0 });
    expect(g.calls.filter((c) => !c.startsWith("GET") && !c.includes("/token"))).toEqual([]);
  });

  it("시각을 바꾸면 수정, 완료하면 ✓ 제목, 항목을 지우면 일정도 삭제", async () => {
    const g = fakeGoogle();
    await syncUser("u1", deps(g.fetcher));
    tables.items = [item("u1", "a", "2026-12-25"), item("u1", "b", "2026-12-21", { done: true })];
    expect(await syncUser("u1", deps(g.fetcher))).toMatchObject({ status: "ok", updated: 2, count: 2 });
    expect(g.events.get(eventIdFor("u1", "b"))?.summary).toBe("✓ [마감] 마감 b");

    tables.items = [item("u1", "a", "2026-12-25")];
    expect(await syncUser("u1", deps(g.fetcher))).toMatchObject({ status: "ok", removed: 1, count: 1 });
    expect([...g.events.keys()]).toEqual([eventIdFor("u1", "a")]);
  });

  it("알림 설정을 바꾸면 모든 일정이 고쳐진다", async () => {
    const g = fakeGoogle();
    await syncUser("u1", deps(g.fetcher));
    tables.calendar_links[0].reminders = ["30m", "1d"];
    expect(await syncUser("u1", deps(g.fetcher))).toMatchObject({ updated: 2 });
  });

  it("사용자가 구글에서 전용 캘린더를 지웠으면 새로 만들고 다시 채운다", async () => {
    const g = fakeGoogle({ calendarGone: true });
    expect(await syncUser("u1", deps(g.fetcher))).toMatchObject({ status: "ok", created: 2 });
    expect(g.state.calendarCreated).toBe(1);
    expect(tables.calendar_links[0].google_calendar_id).toBe("newcal");
  });

  it("권한을 철회했으면 reconnect로 표시한다", async () => {
    const g = fakeGoogle({ revoked: true });
    expect(await syncUser("u1", deps(g.fetcher))).toEqual({ status: "reconnect" });
    expect(tables.calendar_links[0].sync_state).toBe("reconnect");
  });

  it("일정을 만들다 실패하면 error로 남기고 마지막 성공 시각은 건드리지 않는다", async () => {
    const g = fakeGoogle({ failCreates: true });
    expect(await syncUser("u1", deps(g.fetcher))).toEqual({ status: "error" });
    expect(tables.calendar_links[0].sync_state).toBe("error");
    expect(tables.calendar_links[0].last_synced_at).toBeUndefined();
  });
});
