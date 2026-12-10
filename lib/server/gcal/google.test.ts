import { describe, expect, it, vi } from "vitest";
import {
  authUrl, CALENDAR_SCOPE, createCalendar, deleteCalendar, deleteEvent, exchangeCode, findAppCalendar, GoogleError, isAuthRevoked,
  listAppEvents, refreshAccessToken, upsertEvent,
} from "./google";
import type { GoogleEventBody } from "@/lib/calendar/gcal";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const err = (status: number, reason: string) => json({ error: { errors: [{ reason }], status: reason } }, status);
const auth = { clientId: "cid", clientSecret: "csecret" };
const body = { summary: "s" } as unknown as GoogleEventBody;

describe("authUrl", () => {
  it("캘린더 범위(앱이 만든 캘린더만), 오프라인 접근, state를 담는다", () => {
    const url = new URL(authUrl({ clientId: "cid", redirectUri: "https://a/cb", state: "st", loginHint: "a@b.c" }));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("scope")).toBe(CALENDAR_SCOPE);
    expect(CALENDAR_SCOPE).toMatch(/calendar\.app\.created$/);
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("state")).toBe("st");
    expect(url.searchParams.get("redirect_uri")).toBe("https://a/cb");
  });
});

describe("토큰", () => {
  it("코드 교환은 client 정보와 함께 보낸다", async () => {
    const f = vi.fn().mockResolvedValue(json({ access_token: "at", refresh_token: "rt" }));
    expect(await exchangeCode("code", "https://a/cb", auth, f)).toMatchObject({ refresh_token: "rt" });
    const sent = (f.mock.calls[0][1] as RequestInit).body as URLSearchParams;
    expect(sent.get("grant_type")).toBe("authorization_code");
    expect(sent.get("client_secret")).toBe("csecret");
  });
  it("철회된 토큰은 invalid_grant로 알아본다", async () => {
    const f = vi.fn().mockResolvedValue(json({ error: "invalid_grant" }, 400));
    const e = await refreshAccessToken("rt", auth, f).catch((x) => x);
    expect(e).toBeInstanceOf(GoogleError);
    expect(isAuthRevoked(e)).toBe(true);
    expect(isAuthRevoked(new GoogleError(500, "x"))).toBe(false);
  });
});

describe("캘린더·일정", () => {
  it("전용 캘린더를 만들고 id를 돌려준다", async () => {
    const f = vi.fn().mockResolvedValue(json({ id: "cal1" }));
    expect(await createCalendar("그래서 뭐 해?", "Asia/Seoul", "at", f)).toBe("cal1");
    expect(JSON.parse((f.mock.calls[0][1] as RequestInit).body as string)).toEqual({ summary: "그래서 뭐 해?", timeZone: "Asia/Seoul" });
  });
  it("목록은 앱 일정만, 페이지를 이어 가고 취소된 일정은 뺀다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({ items: [{ id: "a", extendedProperties: { private: { fp: "1" } } }, { id: "gone", status: "cancelled" }], nextPageToken: "p2" }))
      .mockResolvedValueOnce(json({ items: [{ id: "b" }] }));
    expect(await listAppEvents("cal1", "at", f)).toEqual([{ id: "a", fp: "1" }, { id: "b", fp: null }]);
    expect(String(f.mock.calls[0][0])).toContain("privateExtendedProperty=sowhat%3D1");
    expect(String(f.mock.calls[1][0])).toContain("pageToken=p2");
  });
  it("만들 때 409(지웠던 id)면 PUT으로 되살린다", async () => {
    const f = vi.fn().mockResolvedValueOnce(err(409, "duplicate")).mockResolvedValueOnce(json({}));
    await upsertEvent("cal1", "ev1", body, "create", "at", f);
    expect((f.mock.calls[1][1] as RequestInit).method).toBe("PUT");
  });
  it("고칠 때 404면 새로 만든다", async () => {
    const f = vi.fn().mockResolvedValueOnce(err(404, "notFound")).mockResolvedValueOnce(json({}));
    await upsertEvent("cal1", "ev1", body, "update", "at", f);
    expect((f.mock.calls[1][1] as RequestInit).method).toBe("POST");
  });
  it("다른 오류는 그대로 던진다", async () => {
    const f = vi.fn().mockResolvedValue(err(403, "rateLimitExceeded"));
    await expect(upsertEvent("cal1", "ev1", body, "create", "at", f)).rejects.toMatchObject({ status: 403 });
  });
  it("이미 없는 일정·캘린더를 지우는 것은 오류가 아니다", async () => {
    const f = vi.fn().mockResolvedValue(err(410, "deleted"));
    await expect(deleteEvent("cal1", "ev1", "at", f)).resolves.toBeUndefined();
    await expect(deleteCalendar("cal1", "at", f)).resolves.toBeUndefined();
  });
});

describe("findAppCalendar (이미 만든 전용 캘린더 찾기)", () => {
  it("이름이 같은 내 캘린더의 id를 돌려준다", async () => {
    const f = vi.fn().mockResolvedValue(
      json({ items: [{ id: "primary", summary: "내 캘린더" }, { id: "cal-old", summary: "그래서 뭐 해?" }, { id: "cal-dup", summary: "그래서 뭐 해?" }] }),
    );
    expect(await findAppCalendar("그래서 뭐 해?", "at", f)).toBe("cal-old");
    expect(String(f.mock.calls[0][0])).toContain("/users/me/calendarList");
    expect(String(f.mock.calls[0][0])).toContain("minAccessRole=owner");
  });
  it("페이지를 넘겨 가며 찾는다", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json({ items: [{ id: "a", summary: "x" }], nextPageToken: "p2" }))
      .mockResolvedValueOnce(json({ items: [{ id: "b", summary: "그래서 뭐 해?" }] }));
    expect(await findAppCalendar("그래서 뭐 해?", "at", f)).toBe("b");
  });
  it("없으면 null", async () => {
    const f = vi.fn().mockResolvedValue(json({ items: [{ id: "a", summary: "x" }] }));
    expect(await findAppCalendar("그래서 뭐 해?", "at", f)).toBeNull();
  });
  it("범위가 목록 조회를 허용하지 않거나(403) 구글 오류면 null — 연결을 막지 않는다", async () => {
    expect(await findAppCalendar("그래서 뭐 해?", "at", vi.fn().mockResolvedValue(err(403, "insufficientPermissions")))).toBeNull();
    expect(await findAppCalendar("그래서 뭐 해?", "at", vi.fn().mockRejectedValue(new Error("network")))).toBeNull();
  });
});
