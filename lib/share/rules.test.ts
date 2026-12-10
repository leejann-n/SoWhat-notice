import { describe, expect, it } from "vitest";
import { makeItem, NOTICE } from "@/lib/calendar/fixtures";
import type { Notice } from "@/lib/core/types";
import { copyToMine, daysLeft, isExpired, isShareId, shareExpiry, toSharedItem, toSharedNotice } from "./rules";

const NOW = new Date("2026-12-10T03:00:00Z");

describe("isShareId", () => {
  it("21자 영숫자·_-만 통과한다", () => {
    expect(isShareId("V1StGXR8_Z5jdHi6B-myT")).toBe(true);
    expect(isShareId("short")).toBe(false);
    expect(isShareId("V1StGXR8_Z5jdHi6B-myT!")).toBe(false);
    expect(isShareId("../../etc/passwd/xxxxxx")).toBe(false);
    expect(isShareId("")).toBe(false);
  });
});

describe("만료 (30일)", () => {
  it("지금부터 30일 뒤", () => {
    expect(shareExpiry(NOW)).toBe("2027-01-09T03:00:00.000Z");
  });
  it("지났으면 만료, 안 지났으면 유효", () => {
    expect(isExpired("2026-12-10T02:59:59Z", NOW)).toBe(true);
    expect(isExpired("2026-12-10T03:00:00Z", NOW)).toBe(true);
    expect(isExpired("2026-12-10T03:00:01Z", NOW)).toBe(false);
  });
  it("값이 없거나 읽을 수 없으면 만료로 본다(모르면 열지 않는다)", () => {
    expect(isExpired(null, NOW)).toBe(true);
    expect(isExpired(undefined, NOW)).toBe(true);
    expect(isExpired("not-a-date", NOW)).toBe(true);
  });
  it("남은 날짜는 올림, 만료는 0", () => {
    expect(daysLeft("2027-01-09T03:00:00Z", NOW)).toBe(30);
    expect(daysLeft("2026-12-10T05:00:00Z", NOW)).toBe(1);
    expect(daysLeft("2026-12-01T00:00:00Z", NOW)).toBe(0);
  });
});

const notice = (): Notice => ({
  ...NOTICE,
  rawText: "원문",
  noticeDate: "2026-12-09",
  source: "text",
  createdAt: "2026-12-09T00:00:00.000Z",
  updatedAt: "2026-12-09T00:00:00.000Z",
  shareId: "V1StGXR8_Z5jdHi6B-myT",
  items: [
    makeItem({
      id: "a",
      type: "deadline",
      text: "제출",
      done: true,
      calendarEventId: "gcal-1",
      due: { date: "2026-12-10", time: "19:00", raw: "" },
      memo: { links: [{ url: "https://example.com", label: "제출" }], facts: [{ label: "장소", value: "3층" }], note: "내 비밀 메모" },
    }),
  ],
});

describe("toSharedNotice (공유로 내보낼 내용)", () => {
  const shared = toSharedNotice(notice());
  it("내 메모·완료 표시·캘린더 일정 id는 빼고 링크·핵심 정보·원문은 남긴다", () => {
    const [item] = shared.items;
    expect(item.memo.note).toBeUndefined();
    expect(JSON.stringify(shared)).not.toContain("내 비밀 메모");
    expect(item.done).toBe(false);
    expect(item.calendarEventId).toBeUndefined();
    expect(item.memo.links).toHaveLength(1);
    expect(item.memo.facts).toEqual([{ label: "장소", value: "3층" }]);
    expect(shared.rawText).toBe("원문");
  });
  it("공유 주소·소유자 정보는 담지 않는다", () => {
    expect(Object.keys(shared).sort()).toEqual(["createdAt", "items", "noticeDate", "rawText", "source", "title"]);
  });
  it("원래 항목은 바꾸지 않는다", () => {
    const n = notice();
    toSharedItem(n.items[0]);
    expect(n.items[0].memo.note).toBe("내 비밀 메모");
    expect(n.items[0].done).toBe(true);
  });
});

describe("copyToMine ([내 목록에 담기])", () => {
  let count = 0;
  const makeId = () => `new-${++count}`;
  it("새 공지·항목 id, 완료 안 함, 공유 정보 없음, 저장 시각은 지금", () => {
    count = 0;
    const copy = copyToMine(toSharedNotice(notice()), makeId, NOW);
    expect(copy.id).toBe("new-1");
    expect(copy.items.map((i) => i.id)).toEqual(["new-2"]);
    expect(copy.items[0].done).toBe(false);
    expect(copy.items[0].memo.note).toBeUndefined();
    expect(copy.shareId).toBeUndefined();
    expect(copy.createdAt).toBe(NOW.toISOString());
    expect(copy.rawText).toBe("원문");
    expect(copy.items[0].due).toEqual({ date: "2026-12-10", time: "19:00", raw: "" });
  });
  it("같은 공유를 두 번 담아도 id가 겹치지 않는다", () => {
    count = 0;
    const a = copyToMine(toSharedNotice(notice()), makeId, NOW);
    const b = copyToMine(toSharedNotice(notice()), makeId, NOW);
    const ids = [a.id, ...a.items.map((i) => i.id), b.id, ...b.items.map((i) => i.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });
});
