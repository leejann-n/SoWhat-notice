import { describe, expect, it } from "vitest";
import { connectResultMessage, relativeTime, syncStatusText } from "./syncStatus";

const NOW = new Date("2026-12-10T12:00:00Z");
describe("relativeTime", () => {
  it.each([
    ["2026-12-10T11:59:40Z", "방금 전"],
    ["2026-12-10T11:55:00Z", "5분 전"],
    ["2026-12-10T09:00:00Z", "3시간 전"],
    ["2026-12-08T12:00:00Z", "2일 전"],
    ["2026-12-10T12:00:30Z", "방금 전"],
  ])("%s → %s", (iso, text) => expect(relativeTime(iso, NOW)).toBe(text));
});

describe("syncStatusText", () => {
  it("동기화됨은 개수와 시각, 나머지 상태는 안내", () => {
    expect(syncStatusText({ state: "ok", count: 12, lastSyncedAt: "2026-12-10T11:59:50Z" }, NOW)).toBe("마감 12개 동기화됨 · 방금 전");
    expect(syncStatusText({ state: "reconnect", count: 0, lastSyncedAt: null }, NOW)).toContain("다시 연결해 주세요");
    expect(syncStatusText({ state: "error", count: 3, lastSyncedAt: null }, NOW)).toContain("다시 시도해요");
    expect(syncStatusText({ state: "idle", count: 0, lastSyncedAt: null }, NOW)).toContain("아직");
  });
});

describe("connectResultMessage", () => {
  it("거절·실패는 구독 링크를 안내하고 알 수 없는 값은 null", () => {
    expect(connectResultMessage("denied")?.text).toContain("구독 링크");
    expect(connectResultMessage("failed")?.text).toContain("구독 링크");
    expect(connectResultMessage("connected")?.tone).toBe("ok");
    expect(connectResultMessage("unavailable")?.text).toContain("관리자 설정이 필요해요");
    expect(connectResultMessage("zzz")).toBeNull();
    expect(connectResultMessage(null)).toBeNull();
  });
});
