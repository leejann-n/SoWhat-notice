import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const create = vi.fn();
const stop = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ getServerClient: async () => ({ auth: { getUser }, marker: "session-client" }) }));
vi.mock("@/lib/server/share", () => ({
  createShare: (...a: unknown[]) => create(...a),
  stopShare: (...a: unknown[]) => stop(...a),
}));

import { POST as share } from "./route";
import { POST as stopRoute } from "./stop/route";

const ORIGIN = "http://localhost:3000";
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, { method: "POST", headers: { host: "localhost:3000", origin: ORIGIN, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
  create.mockResolvedValue({ shareId: "V1StGXR8_Z5jdHi6B-myT", expiresAt: "2027-01-09T03:00:00.000Z" });
  stop.mockResolvedValue(true);
});

describe("POST /api/share (FR-32)", () => {
  it("로그인한 사용자의 세션 클라이언트로 공유를 켜고 id와 만료를 돌려준다", async () => {
    const res = await share(post("/api/share", { noticeId: "n1" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ shareId: "V1StGXR8_Z5jdHi6B-myT", expiresAt: "2027-01-09T03:00:00.000Z" });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ marker: "session-client" }), "n1", expect.any(Date), expect.any(Function));
    const makeId = create.mock.calls[0][3] as () => string;
    expect(makeId()).toMatch(/^[A-Za-z0-9_-]{21}$/);
  });
  it("로그인하지 않았으면 401, 다른 사이트에서 온 요청은 403, 아무것도 만들지 않는다", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await share(post("/api/share", { noticeId: "n1" }))).status).toBe(401);
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    expect((await share(post("/api/share", { noticeId: "n1" }, { origin: "https://evil.example" }))).status).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });
  it("공지 id가 없거나 이상하면 400", async () => {
    expect((await share(post("/api/share", {}))).status).toBe(400);
    expect((await share(post("/api/share", { noticeId: 5 }))).status).toBe(400);
    expect((await share(post("/api/share", "not json"))).status).toBe(400);
    expect((await share(post("/api/share", { noticeId: "x".repeat(65) }))).status).toBe(400);
  });
  it("저장 전이거나 내 공지가 아니면 404와 안내 문구", async () => {
    create.mockResolvedValue(null);
    const res = await share(post("/api/share", { noticeId: "n1" }));
    expect(res.status).toBe(404);
    expect((await res.json()).message).toBe("먼저 저장하면 공유할 수 있어요");
  });
  it("DB 오류는 500", async () => {
    create.mockRejectedValue(new Error("db"));
    expect((await share(post("/api/share", { noticeId: "n1" }))).status).toBe(500);
  });
});

describe("POST /api/share/stop", () => {
  it("본인의 세션 클라이언트로 공유를 끈다", async () => {
    const res = await stopRoute(post("/api/share/stop", { noticeId: "n1" }));
    expect(res.status).toBe(200);
    expect(stop).toHaveBeenCalledWith(expect.objectContaining({ marker: "session-client" }), "n1");
  });
  it("비로그인 401, 다른 사이트 403, 잘못된 요청 400", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await stopRoute(post("/api/share/stop", { noticeId: "n1" }))).status).toBe(401);
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    expect((await stopRoute(post("/api/share/stop", { noticeId: "n1" }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await stopRoute(post("/api/share/stop", {}))).status).toBe(400);
    expect(stop).not.toHaveBeenCalled();
  });
  it("DB 오류는 500", async () => {
    stop.mockRejectedValue(new Error("db"));
    expect((await stopRoute(post("/api/share/stop", { noticeId: "n1" }))).status).toBe(500);
  });
});
