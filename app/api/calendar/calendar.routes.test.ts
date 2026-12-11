import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeState } from "@/lib/server/crypto";

const getUser = vi.fn();
const rows: { calendar_links: Record<string, unknown>[] } = { calendar_links: [] };
const written: { op: string; table: string; value: unknown }[] = [];
const sync = vi.fn();
const exchange = vi.fn();
const createCal = vi.fn();
const findCal = vi.fn();
let listResult: { data: unknown; error: unknown };
let failRunLog = false;

vi.mock("@/lib/supabase/server", () => ({
  getServerClient: async () => ({
    auth: { getUser },
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows.calendar_links[0] ?? null, error: null }) }) }),
      update: (value: unknown) => ({
        eq: async () => {
          written.push({ op: "update", table, value });
          return { error: null };
        },
      }),
    }),
  }),
}));
vi.mock("@/lib/server/supabaseAdmin", () => ({
  getAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: rows.calendar_links[0] ?? null, error: null }) }),
        not: () => ({ neq: async () => listResult }),
      }),
      insert: (value: unknown) => {
        if (failRunLog && table === "cron_runs") throw new Error("relation cron_runs does not exist");
        written.push({ op: "insert", table, value });
        return Object.assign(Promise.resolve({ error: null }), {
          select: () => ({ single: async () => ({ data: { id: 77 }, error: null }) }),
        });
      },
      update: (value: unknown) => ({
        eq: async () => {
          if (failRunLog && table === "cron_runs") throw new Error("relation cron_runs does not exist");
          written.push({ op: "update", table, value });
          return { error: null };
        },
      }),
    }),
  }),
}));
vi.mock("@/lib/server/gcal/sync", () => ({ syncUser: (...a: unknown[]) => sync(...a) }));
vi.mock("@/lib/server/gcal/google", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/gcal/google")>()),
  exchangeCode: (...a: unknown[]) => exchange(...a),
  createCalendar: (...a: unknown[]) => createCal(...a),
  findAppCalendar: (...a: unknown[]) => findCal(...a),
}));

import { GET as callback } from "./callback/route";
import { GET as connect } from "./connect/route";
import { POST as reminders } from "./reminders/route";
import { POST as syncRoute } from "./sync/route";
import { GET as status } from "./status/route";
import { GET as cron } from "../cron/calendar/route";

const ORIGIN = "http://localhost:3000";
const SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const KEY = randomBytes(32).toString("base64");
process.env.TOKEN_ENCRYPTION_KEY = KEY; // it.each 인자가 beforeEach보다 먼저 계산되므로 키를 먼저 정해 둔다

beforeEach(() => {
  vi.clearAllMocks();
  written.length = 0;
  rows.calendar_links = [];
  listResult = { data: [{ user_id: "u1" }, { user_id: "u2" }], error: null };
  failRunLog = false;
  process.env.TOKEN_ENCRYPTION_KEY = KEY;
  process.env.GOOGLE_CLIENT_ID = "cid";
  process.env.GOOGLE_CLIENT_SECRET = "csecret";
  process.env.CRON_SECRET = "cron-secret";
  getUser.mockResolvedValue({ data: { user: { id: "u1", email: "a@b.c" } } });
  sync.mockResolvedValue({ status: "ok", count: 1, created: 1, updated: 0, removed: 0 });
  exchange.mockResolvedValue({ access_token: "at", refresh_token: "rt-secret", scope: SCOPE });
  createCal.mockResolvedValue("cal1");
  findCal.mockResolvedValue(null);
});

const loc = (res: Response) => res.headers.get("location") ?? "";
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, { method: "POST", headers: { host: "localhost:3000", origin: ORIGIN, ...headers }, body: JSON.stringify(body) });

describe("GET /api/calendar/connect", () => {
  it("로그인한 사용자를 구글 동의 화면으로 보내고 nonce 쿠키를 심는다", async () => {
    const res = await connect(new NextRequest(`${ORIGIN}/api/calendar/connect`));
    const url = new URL(loc(res));
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("scope")).toBe(SCOPE);
    expect(url.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/calendar/callback`);
    expect(res.cookies.get("sw_gcal_nonce")?.value).toBeTruthy();
  });
  it("로그인하지 않았으면 구글로 보내지 않고 설정으로 돌려보낸다", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect(loc(await connect(new NextRequest(`${ORIGIN}/api/calendar/connect`)))).toBe(`${ORIGIN}/settings?calendar=login`);
  });
  it("서버 설정이 없으면 unavailable", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    expect(loc(await connect(new NextRequest(`${ORIGIN}/api/calendar/connect`)))).toContain("calendar=unavailable");
  });
});

describe("GET /api/calendar/callback", () => {
  const call = (query: string, cookie?: string) =>
    callback(new NextRequest(`${ORIGIN}/api/calendar/callback?${query}`, { headers: cookie ? { cookie: `sw_gcal_nonce=${cookie}` } : {} }));
  const state = (user = "u1", nonce = "n1", at = Date.now()) => encodeURIComponent(makeState(user, nonce, at));

  it("정상: 토큰을 암호화해 저장하고 connected로 돌아간다 (refresh token 원문은 저장하지 않는다)", async () => {
    const res = await call(`code=c&state=${state()}`, "n1");
    expect(loc(res)).toBe(`${ORIGIN}/settings?calendar=connected`);
    const saved = written.find((w) => w.table === "calendar_links")!.value as Record<string, unknown>;
    expect(saved.google_refresh_token).toMatch(/^v1\./);
    expect(JSON.stringify(saved)).not.toContain("rt-secret");
    expect(saved).toMatchObject({ google_calendar_id: "cal1", reminders: ["30m"] });
    expect(String(saved.ics_token)).toHaveLength(32);
  });
  it("저장된 캘린더 id가 없어도 구글에 이미 만든 전용 캘린더가 있으면 새로 만들지 않고 그걸 쓴다", async () => {
    findCal.mockResolvedValue("cal-existing");
    await call(`code=c&state=${state()}`, "n1");
    expect(findCal).toHaveBeenCalledWith("그래서 뭐 해?", "at");
    expect(createCal).not.toHaveBeenCalled();
    expect(written.find((w) => w.table === "calendar_links")!.value).toMatchObject({ google_calendar_id: "cal-existing" });
  });
  it("찾지 못하면(없음·조회 불가) 새로 만든다", async () => {
    await call(`code=c&state=${state()}`, "n1");
    expect(findCal).toHaveBeenCalledTimes(1);
    expect(createCal).toHaveBeenCalledTimes(1);
    expect(written.find((w) => w.table === "calendar_links")!.value).toMatchObject({ google_calendar_id: "cal1" });
  });
  it("저장된 id가 있으면 구글에 찾아보지도 만들지도 않는다", async () => {
    rows.calendar_links = [{ google_calendar_id: "stored", google_refresh_token: null }];
    await call(`code=c&state=${state()}`, "n1");
    expect(findCal).not.toHaveBeenCalled();
    expect(createCal).not.toHaveBeenCalled();
  });
  it("이미 구독 행이 있으면 그 행에 이어 쓰고 구독 토큰은 건드리지 않는다", async () => {
    rows.calendar_links = [{ google_calendar_id: null, google_refresh_token: null }];
    await call(`code=c&state=${state()}`, "n1");
    const w = written.find((x) => x.table === "calendar_links")!;
    expect(w.op).toBe("update");
    expect(w.value).not.toHaveProperty("ics_token");
    expect(w.value).toMatchObject({ reminders: ["30m"] });
  });
  it("다시 연결할 때는 알림 선택과 기존 전용 캘린더를 유지한다", async () => {
    rows.calendar_links = [{ google_calendar_id: "oldcal", google_refresh_token: "v1.x.y.z" }];
    await call(`code=c&state=${state()}`, "n1");
    const value = written.find((x) => x.table === "calendar_links")!.value as Record<string, unknown>;
    expect(value.google_calendar_id).toBe("oldcal");
    expect(value).not.toHaveProperty("reminders");
    expect(createCal).not.toHaveBeenCalled();
  });
  it("사용자가 거절하면 denied", async () => {
    expect(loc(await call("error=access_denied", "n1"))).toContain("calendar=denied");
    expect(exchange).not.toHaveBeenCalled();
  });
  it("캘린더 권한을 빼고 허용했거나 refresh token이 없으면 연결로 치지 않는다", async () => {
    exchange.mockResolvedValue({ access_token: "at", refresh_token: "rt", scope: "openid email" });
    expect(loc(await call(`code=c&state=${state()}`, "n1"))).toContain("calendar=denied");
    exchange.mockResolvedValue({ access_token: "at", scope: SCOPE });
    expect(loc(await call(`code=c&state=${state()}`, "n1"))).toContain("calendar=denied");
    expect(written).toEqual([]);
  });
  it.each([
    ["쿠키 없음", `code=c&state=${state()}`, undefined],
    ["다른 브라우저의 nonce", `code=c&state=${state()}`, "other"],
    ["서명이 틀린 state", "code=c&state=abc.def", "n1"],
    ["만료된 state", `code=c&state=${state("u1", "n1", Date.now() - 11 * 60 * 1000)}`, "n1"],
    ["state 없음", "code=c", "n1"],
    ["code 없음", `state=${state()}`, "n1"],
  ])("거절: %s", async (_name, query, cookie) => {
    expect(loc(await call(query, cookie))).toContain("calendar=failed");
    expect(exchange).not.toHaveBeenCalled();
    expect(written).toEqual([]);
  });
  it("state의 사용자와 지금 로그인한 사용자가 다르면 거절", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "attacker" } } });
    expect(loc(await call(`code=c&state=${state("u1")}`, "n1"))).toContain("calendar=failed");
    expect(written).toEqual([]);
  });
  it("구글 오류는 failed", async () => {
    exchange.mockRejectedValue(new Error("x"));
    expect(loc(await call(`code=c&state=${state()}`, "n1"))).toContain("calendar=failed");
  });
});

describe("GET /api/calendar/status", () => {
  it("로그인하지 않으면 401", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await status()).status).toBe(401);
  });
  it("연결 상태를 돌려주고 토큰 값은 싣지 않는다", async () => {
    rows.calendar_links = [{ google_calendar_id: "cal1", google_refresh_token: "v1.a.b.c", sync_state: "ok", last_synced_at: "2026-12-10T00:00:00Z", last_synced_count: 3, reminders: ["1d"] }];
    const body = await (await status()).json();
    expect(body).toEqual({ available: true, missing: [], connected: true, state: "ok", lastSyncedAt: "2026-12-10T00:00:00Z", count: 3, reminders: ["1d"] });
  });
  it("서버 설정이 빠지면 available=false와 빠진 설정의 이름만 알려 준다(값은 싣지 않는다)", async () => {
    delete process.env.GOOGLE_CLIENT_SECRET;
    process.env.TOKEN_ENCRYPTION_KEY = "short";
    const text = JSON.stringify(await (await status()).json());
    expect(JSON.parse(text)).toMatchObject({ available: false, missing: ["GOOGLE_CLIENT_SECRET", "TOKEN_ENCRYPTION_KEY(형식 오류)"] });
    expect(text).not.toContain("csecret");
    expect(text).not.toContain("short");
  });
  it("연결 여부는 토큰으로 본다: 캘린더 id만 남은 행(해제 뒤)은 연결 안 됨, 토큰 값은 응답에 없다", async () => {
    rows.calendar_links = [{ google_calendar_id: "kept", google_refresh_token: null, sync_state: "idle", last_synced_count: 0, reminders: ["30m"] }];
    expect(await (await status()).json()).toMatchObject({ connected: false });
    rows.calendar_links = [{ google_calendar_id: "kept", google_refresh_token: "v1.secret.secret.secret", sync_state: "ok", last_synced_count: 1, reminders: ["30m"] }];
    const res = await status();
    const text = JSON.stringify(await res.json());
    expect(JSON.parse(text)).toMatchObject({ connected: true });
    expect(text).not.toContain("secret");
  });
  it("행이 없으면 연결 안 됨", async () => {
    expect(await (await status()).json()).toMatchObject({ connected: false, state: "idle" });
  });
});

describe("POST /api/calendar/sync · reminders", () => {
  it("다른 사이트에서 온 요청과 비로그인 요청은 거절", async () => {
    expect((await syncRoute(post("/api/calendar/sync", {}, { origin: "https://evil.example" }))).status).toBe(403);
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await syncRoute(post("/api/calendar/sync", {}))).status).toBe(401);
    expect(sync).not.toHaveBeenCalled();
  });
  it("요청에 다른 사용자 id가 있어도 세션의 사용자만 동기화한다", async () => {
    await syncRoute(post("/api/calendar/sync", { userId: "someone-else" }));
    expect(sync).toHaveBeenCalledWith("u1", expect.objectContaining({ appOrigin: ORIGIN }));
  });
  it("서버 설정이 없으면 동기화는 not_connected가 아니라 unavailable로 답한다", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    expect(await (await syncRoute(post("/api/calendar/sync", {}))).json()).toEqual({ status: "unavailable" });
    expect(sync).not.toHaveBeenCalled();
  });
  it("알림을 알려진 값만 저장하고 바로 동기화한다", async () => {
    const res = await reminders(post("/api/calendar/reminders", { reminders: ["1d", "bogus"] }));
    expect(await res.json()).toMatchObject({ reminders: ["1d"] });
    expect(written[0].value).toEqual({ reminders: ["1d"] });
    expect(sync).toHaveBeenCalledTimes(1);
    expect((await reminders(post("/api/calendar/reminders", { reminders: "x" }))).status).toBe(400);
  });
});

describe("GET /api/cron/calendar", () => {
  const call = (auth?: string, ua?: string) =>
    cron(new Request(`${ORIGIN}/api/cron/calendar`, { headers: { ...(auth ? { authorization: auth } : {}), ...(ua ? { "user-agent": ua } : {}) } }));
  const runs = () => written.filter((w) => w.table === "cron_runs");
  const lastRun = () => runs().filter((w) => w.op === "update").at(-1)?.value as Record<string, unknown>;

  it("비밀 값이 맞아야 실행한다", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(sync).not.toHaveBeenCalled();
    const res = await call("Bearer cron-secret");
    expect(await res.json()).toEqual({ ok: 2, error: 0, reconnect: 0, left: 0 });
    expect(sync).toHaveBeenCalledTimes(2);
  });
  it("CRON_SECRET이 비어 있으면 누구도 못 부른다", async () => {
    delete process.env.CRON_SECRET;
    expect((await call("Bearer undefined")).status).toBe(401);
    expect((await call("Bearer ")).status).toBe(401);
  });

  it("실행하면 시작 행을 먼저 남기고 끝나면 처리한 사용자 수와 결과로 마무리한다", async () => {
    await call("Bearer cron-secret");
    const [start] = runs();
    expect(start).toMatchObject({ op: "insert", value: { job: "calendar", outcome: "running" } });
    expect(typeof (start.value as { started_at: string }).started_at).toBe("string");
    expect(lastRun()).toMatchObject({ outcome: "ok", users_total: 2, ok: 2, error: 0, reconnect: 0, left_over: 0, error_codes: {}, http_status: 200 });
    expect(typeof lastRun().finished_at).toBe("string");
  });
  it("일부가 실패하면 partial로 두고 오류 코드를 세어 남긴다(토큰·메시지 없음)", async () => {
    sync
      .mockResolvedValueOnce({ status: "error", code: "google_403" })
      .mockResolvedValueOnce({ status: "error", code: "google_403" })
      .mockResolvedValueOnce({ status: "reconnect" });
    listResult = { data: [{ user_id: "u1" }, { user_id: "u2" }, { user_id: "u3" }], error: null };
    await call("Bearer cron-secret");
    expect(lastRun()).toMatchObject({ outcome: "partial", users_total: 3, ok: 0, error: 2, reconnect: 1, error_codes: { google_403: 2 } });
    expect(JSON.stringify(runs())).not.toMatch(/cron-secret|rt-secret|csecret/);
  });
  it("사용자 목록을 못 읽으면 list_failed와 DB 오류 코드를 남긴다", async () => {
    listResult = { data: null, error: { code: "42P01", message: "relation x does not exist" } };
    expect((await call("Bearer cron-secret")).status).toBe(500);
    expect(lastRun()).toMatchObject({ outcome: "list_failed", http_status: 500, error_codes: { "42P01": 1 } });
  });
  it("구글 설정이 없으면 not_configured로 남긴다", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    await call("Bearer cron-secret");
    expect(lastRun()).toMatchObject({ outcome: "not_configured", http_status: 200 });
  });
  it("크론이 부른 거절(401)만 기록하고, 비밀 값이 서버에 없는지도 구분한다", async () => {
    await call("Bearer wrong", "vercel-cron/1.0");
    expect(runs().at(-1)?.value).toMatchObject({ outcome: "unauthorized", http_status: 401 });
    delete process.env.CRON_SECRET;
    await call(undefined, "vercel-cron/1.0");
    expect(runs().at(-1)?.value).toMatchObject({ outcome: "no_secret_configured", http_status: 401 });
  });
  it("아무나 부른 거절은 DB에 쓰지 않는다", async () => {
    await call("Bearer wrong", "curl/8");
    await call();
    expect(runs()).toHaveLength(0);
  });
  it("기록을 못 남겨도(표가 아직 없어도) 동기화는 그대로 돈다", async () => {
    failRunLog = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call("Bearer cron-secret");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: 2, error: 0, reconnect: 0, left: 0 });
    expect(sync).toHaveBeenCalledTimes(2);
    expect(logged.mock.calls.flat().join(" ")).toContain("[cron]");
    logged.mockRestore();
  });
});
