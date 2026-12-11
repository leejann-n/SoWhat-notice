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
function fakeGoogle(opts: { revoked?: boolean; calendarGone?: boolean; failCreates?: boolean; onFirstWrite?: () => void } = {}) {
  const events = new Map<string, { id: string; extendedProperties: { private: { fp: string } }; summary: string }>();
  const calls: string[] = [];
  const sent: { method: string; body: Row }[] = [];
  let wrote = false;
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
    if (body && (method === "POST" || method === "PUT")) {
      sent.push({ method, body: body as unknown as Row });
      if (!wrote) {
        wrote = true;
        opts.onFirstWrite?.(); // 동기화 도중에 사용자가 항목을 고치는 상황
      }
    }
    if (opts.failCreates && method === "POST") return json({ error: { errors: [{ reason: "backendError" }] } }, 500);
    if (method === "POST" && body) events.set(body.id, body);
    if (method === "PUT" && body) events.set(body.id, body);
    if (method === "DELETE") events.delete(url.pathname.split("/").pop()!);
    return json({});
  }) as typeof fetch;
  return { fetcher, events, calls, state, sent };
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
    expect(await syncUser("u1", deps(g.fetcher))).toEqual({ status: "error", code: "event_write_failed" });
    expect(tables.calendar_links[0].sync_state).toBe("error");
    expect(tables.calendar_links[0].last_synced_at).toBeUndefined();
  });

  it("바뀐 게 없어도 성공하면 마지막 동기화 시각을 새로 쓴다", async () => {
    const g = fakeGoogle();
    await syncUser("u1", deps(g.fetcher));
    tables.calendar_links[0].last_synced_at = "2020-01-01T00:00:00.000Z";
    const again = await syncUser("u1", deps(g.fetcher));
    expect(again).toMatchObject({ status: "ok", created: 0, updated: 0, removed: 0 });
    expect(tables.calendar_links[0].last_synced_at).not.toBe("2020-01-01T00:00:00.000Z");
    expect(Date.now() - new Date(String(tables.calendar_links[0].last_synced_at)).getTime()).toBeLessThan(5_000);
  });

  it("구글이 오류로 답하면 상태 번호만 코드로 돌려주고 토큰은 담지 않는다", async () => {
    const fetcher = (async (input: RequestInfo | URL) =>
      new URL(String(input)).hostname === "oauth2.googleapis.com"
        ? new Response(JSON.stringify({ access_token: "at-secret" }))
        : new Response(JSON.stringify({ error: { errors: [{ reason: "rateLimitExceeded" }] } }), { status: 403 })) as typeof fetch;
    const result = await syncUser("u1", deps(fetcher));
    expect(result).toEqual({ status: "error", code: "google_403" });
    expect(JSON.stringify(result)).not.toMatch(/at-secret|rt/);
  });
});

describe("시각과 완료 표시 (버그 수정)", () => {
  const timed = (done = false) => item("u1", "a", "2026-12-10", { due_time: "19:00:00", done });
  const times = (body: Row) => [body.start, body.end];
  const expected = [
    { dateTime: "2026-12-10T18:30:00+09:00", timeZone: "Asia/Seoul" },
    { dateTime: "2026-12-10T19:00:00+09:00", timeZone: "Asia/Seoul" },
  ];

  it("만들 때(POST)도 고칠 때(PUT)도 서울 19:00 마감은 18:30~19:00 Asia/Seoul로 보낸다", async () => {
    tables.items = [timed()];
    const g = fakeGoogle();
    await syncUser("u1", deps(g.fetcher));
    expect(g.sent.map((s) => s.method)).toEqual(["POST"]);
    expect(times(g.sent[0].body)).toEqual(expected);

    tables.items = [timed(true)];
    await syncUser("u1", deps(g.fetcher));
    expect(g.sent.map((s) => s.method)).toEqual(["POST", "PUT"]);
    expect(times(g.sent[1].body)).toEqual(expected);
    expect(g.sent[1].body.summary).toBe("✓ [마감] 마감 a");
  });

  it("지웠던 일정 id가 남아 409로 되살릴 때도 같은 시각으로 보낸다", async () => {
    tables.items = [timed()];
    const bodies: Row[] = [];
    const stored: Row[] = []; // 구글에 실제로 들어간 일정
    let posted = false;
    const fetcher = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (url.hostname === "oauth2.googleapis.com") return json({ access_token: "at" });
      if ((init.method ?? "GET") === "GET") return json({ items: stored });
      const body = JSON.parse(String(init.body)) as Row;
      bodies.push(body);
      if (init.method === "POST" && !posted) {
        posted = true;
        return json({ error: { errors: [{ reason: "duplicate" }] } }, 409);
      }
      stored.splice(0, stored.length, body);
      return json({});
    }) as typeof fetch;
    await syncUser("u1", deps(fetcher));
    expect(bodies).toHaveLength(2); // POST(409) 뒤 PUT으로 되살림. 그 뒤에는 차이가 없어 멈춘다
    for (const body of bodies) expect(times(body)).toEqual(expected);
  });

  it("동기화 도중에 완료로 바뀌어도 낡은 값으로 끝내지 않고 ✓까지 따라잡는다", async () => {
    tables.items = [timed(false)];
    const g = fakeGoogle({ onFirstWrite: () => (tables.items = [timed(true)]) });
    const result = await syncUser("u1", deps(g.fetcher));
    expect(result).toMatchObject({ status: "ok" });
    expect(g.events.get(eventIdFor("u1", "a"))?.summary).toBe("✓ [마감] 마감 a");
  });

  it("끝없이 고치지 않는다: 계속 바뀌어도 세 번까지만 다시 맞춘다", async () => {
    let flip = false;
    tables.items = [timed(false)];
    const g = fakeGoogle();
    const original = g.fetcher;
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if ((init?.method ?? "GET") !== "GET") {
        flip = !flip;
        tables.items = [timed(flip)];
      }
      return original(input, init);
    }) as typeof fetch;
    await syncUser("u1", deps(fetcher));
    expect(g.sent.length).toBeLessThanOrEqual(3);
  });
});
