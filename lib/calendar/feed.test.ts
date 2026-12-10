import { describe, expect, it } from "vitest";
import { makeItem } from "./fixtures";
import { buildFeed, feedEvents, isInFeed } from "./feed";

const NOW = new Date("2026-12-10T03:00:00Z"); // 서울 2026-12-10 12:00
const dl = (id: string, date: string, extra: object = {}) =>
  makeItem({ id, type: "deadline", text: `마감 ${id}`, due: { date, time: "18:00", raw: "" }, ...extra });

describe("isInFeed", () => {
  it("미완료 마감은 지난 것도 넣는다", () => {
    expect(isInFeed(dl("a", "2026-01-01"), NOW)).toBe(true);
  });
  it("완료한 마감은 마감일이 최근 30일 안일 때만", () => {
    expect(isInFeed(dl("a", "2026-11-10", { done: true }), NOW)).toBe(true); // 30일 전
    expect(isInFeed(dl("b", "2026-11-09", { done: true }), NOW)).toBe(false); // 31일 전
    expect(isInFeed(dl("c", "2027-01-01", { done: true }), NOW)).toBe(true);
  });
  it("날짜 없는 마감·할 일은 뺀다", () => {
    expect(isInFeed(makeItem({ id: "x", type: "deadline", text: "날짜 없음" }), NOW)).toBe(false);
    expect(isInFeed(makeItem({ id: "y", type: "todo", text: "할 일" }), NOW)).toBe(false);
  });
});

describe("feedEvents", () => {
  const notices = [
    { id: "n1", title: "공지1", items: [dl("late", "2026-12-20"), dl("early", "2026-12-11", { done: true })] },
    { id: "n2", title: "공지2", items: [dl("mid", "2026-12-15")] },
  ];
  it("시작 시각 순으로 정렬하고 완료는 ✓를 붙인다", () => {
    const events = feedEvents(notices, NOW);
    expect(events.map((e) => e.uid)).toEqual(["early@sowhat.app", "mid@sowhat.app", "late@sowhat.app"]);
    expect(events[0].title).toBe("✓ [마감] 마감 early");
    expect(events[1].title).toBe("[마감] 마감 mid");
  });
});

describe("buildFeed", () => {
  it("iCalendar 형식: CRLF, VCALENDAR 한 쌍, UID 고정, 서울 시간대", () => {
    const text = buildFeed([{ id: "n1", title: "공지", items: [dl("a", "2026-12-20")] }], NOW);
    expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text).toContain("UID:a@sowhat.app");
    expect(text).toContain("TZID:Asia/Seoul");
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(text).not.toMatch(/[^\r]\n/);
    for (const line of text.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it("같은 입력이면 UID는 매번 같다", () => {
    const n = [{ id: "n1", title: "공지", items: [dl("a", "2026-12-20")] }];
    const uid = (s: string) => s.match(/UID:.*/)?.[0];
    expect(uid(buildFeed(n, NOW))).toBe(uid(buildFeed(n, new Date(NOW.getTime() + 86400000))));
  });
  it("마감이 없어도 빈 캘린더를 돌려준다", () => {
    const text = buildFeed([], NOW);
    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).not.toContain("BEGIN:VEVENT");
  });
});
