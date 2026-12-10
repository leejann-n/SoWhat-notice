import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
const filters: { table: string; col: string; val: unknown }[] = [];
let failTable: string | null = null;

function query(table: string) {
  let rows = db[table] ?? [];
  const q = {
    select: () => q,
    eq: (col: string, val: unknown) => {
      filters.push({ table, col, val });
      rows = rows.filter((r) => r[col] === val);
      return q;
    },
    order: () => q,
    maybeSingle: async () => ({ data: rows[0] ?? null, error: failTable === table ? new Error("x") : null }),
    then: (resolve: (v: unknown) => void) => resolve({ data: rows, error: failTable === table ? new Error("x") : null }),
  };
  return q;
}
vi.mock("@/lib/server/supabaseAdmin", () => ({ getAdminClient: () => ({ from: query }) }));

const TOKEN = "a".repeat(32);
const call = (segment: string) => GET(new Request("http://x/cal/" + segment), { params: Promise.resolve({ token: segment }) });
const item = (user: string, id: string) => ({
  notice_id: `n-${user}`, id, user_id: user, position: 0, type: "deadline", text: `마감 ${id}`, detail: null,
  due_date: "2999-01-01", due_time: null, due_raw: null, evidence: null, needs_review: false, review_reasons: [],
  origin: "ai", done: false, gcal_event_id: null, memo: { links: [], facts: [] },
});

beforeEach(() => {
  failTable = null;
  filters.length = 0;
  db.calendar_links = [{ user_id: "u1", ics_token: TOKEN }];
  db.notices = [{ id: "n-u1", user_id: "u1", title: "내 공지" }, { id: "n-u2", user_id: "u2", title: "남의 공지" }];
  db.items = [item("u1", "mine"), item("u2", "theirs")];
});

describe("GET /cal/{token}.ics (FR-31)", () => {
  it("토큰 주인의 마감만 iCalendar로 돌려준다", async () => {
    const res = await call(`${TOKEN}.ics`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/calendar");
    expect(res.headers.get("cache-control")).toContain("no-store");
    const text = await res.text();
    expect(text).toContain("UID:mine@sowhat.app");
    expect(text).not.toContain("theirs");
    expect(text).not.toContain("남의 공지");
  });

  it("공지와 항목을 읽을 때 항상 토큰 주인의 user_id로 거른다", async () => {
    await call(`${TOKEN}.ics`);
    for (const table of ["notices", "items"]) {
      expect(filters.filter((f) => f.table === table)).toEqual([{ table, col: "user_id", val: "u1" }]);
    }
  });

  it("없는 토큰과 형식이 틀린 토큰은 같은 404", async () => {
    const unknown = await call(`${"b".repeat(32)}.ics`);
    const malformed = await call("nope.ics");
    expect(unknown.status).toBe(404);
    expect(malformed.status).toBe(404);
    expect(await unknown.text()).toBe(await malformed.text());
  });

  it("DB 오류는 503이고 내용을 싣지 않는다", async () => {
    failTable = "items";
    const res = await call(`${TOKEN}.ics`);
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain(TOKEN);
  });
});
