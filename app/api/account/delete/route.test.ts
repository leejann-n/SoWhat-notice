import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const getUser = vi.fn();
const signOut = vi.fn();
const deleteUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  getServerClient: async () => ({ auth: { getUser, signOut } }),
}));
vi.mock("@/lib/server/supabaseAdmin", () => ({
  getAdminClient: () => ({ auth: { admin: { deleteUser } } }),
}));

const disconnect = vi.fn();
vi.mock("@/lib/server/gcal/disconnect", () => ({ disconnectUser: (...a: unknown[]) => disconnect(...a) }));
const creds = vi.fn();
vi.mock("@/lib/server/gcal/env", () => ({ googleCreds: () => creds() }));

const call = (headers: Record<string, string> = {}, body?: unknown) =>
  POST(
    new Request("http://localhost:3000/api/account/delete", {
      method: "POST",
      headers: { host: "localhost:3000", origin: "http://localhost:3000", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  deleteUser.mockResolvedValue({ error: null });
  signOut.mockResolvedValue({});
  creds.mockReturnValue(null);
  disconnect.mockResolvedValue({ calendarDeleted: true });
});

describe("POST /api/account/delete (FR-28)", () => {
  it("로그인한 본인의 계정을 삭제한다", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(deleteUser).toHaveBeenCalledWith("u1");
    expect(signOut).toHaveBeenCalled();
  });

  it("요청에 다른 사용자 id가 실려 있어도 세션의 사용자만 지운다", async () => {
    await call({}, { userId: "someone-else" });
    expect(deleteUser).toHaveBeenCalledTimes(1);
    expect(deleteUser).toHaveBeenCalledWith("u1");
  });

  it("로그인하지 않았으면 401이고 아무것도 지우지 않는다", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const res = await call();
    expect(res.status).toBe(401);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("다른 사이트에서 온 요청은 403", async () => {
    const res = await call({ origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(getUser).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("삭제에 실패하면 500과 안내 문구, 로그아웃하지 않는다", async () => {
    deleteUser.mockResolvedValue({ error: { message: "boom" } });
    const res = await call();
    expect(res.status).toBe(500);
    expect((await res.json()).message).toBe("탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요");
    expect(signOut).not.toHaveBeenCalled();
  });

  it("이미 삭제돼서 로그아웃이 실패해도 성공으로 본다", async () => {
    signOut.mockRejectedValue(new Error("no session"));
    expect((await call()).status).toBe(200);
  });

  it("구글 캘린더 설정이 있으면 탈퇴 전에 전용 캘린더와 권한을 정리한다 (FR-30)", async () => {
    creds.mockReturnValue({ clientId: "c", clientSecret: "s" });
    await call();
    expect(disconnect).toHaveBeenCalledWith("u1", { deleteCalendar: true }, expect.objectContaining({ clientId: "c" }));
    expect(disconnect.mock.invocationCallOrder[0]).toBeLessThan(deleteUser.mock.invocationCallOrder[0]);
  });

  it("캘린더 정리가 실패해도 탈퇴는 끝까지 한다", async () => {
    creds.mockReturnValue({ clientId: "c", clientSecret: "s" });
    disconnect.mockRejectedValue(new Error("google down"));
    expect((await call()).status).toBe(200);
    expect(deleteUser).toHaveBeenCalledWith("u1");
  });
});
