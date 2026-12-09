import { describe, expect, it } from "vitest";
import { makeItem, NOTICE } from "./fixtures";
import { toCalendarEvent } from "./event";
import { googleCalendarUrl } from "./googleLink";

describe("googleCalendarUrl", () => {
  it("시간 일정은 dates에 시작/끝, ctz Asia/Seoul", () => {
    const url = new URL(googleCalendarUrl(toCalendarEvent(NOTICE.items[0], NOTICE)));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("[마감] PRD 문서 제출");
    expect(url.searchParams.get("dates")).toBe("20261209T120000/20261209T123000");
    expect(url.searchParams.get("ctz")).toBe("Asia/Seoul");
    expect(url.searchParams.get("details")).toContain("프로젝트 문서 제출 안내");
  });

  it("종일 일정은 날짜만", () => {
    const item = makeItem({ id: "a", type: "deadline", text: "종일", due: { date: "2026-12-31", raw: "" } });
    const url = new URL(googleCalendarUrl(toCalendarEvent(item, { ...NOTICE, items: [item] })));
    expect(url.searchParams.get("dates")).toBe("20261231/20270101");
  });

  it("&, #, 공백, 줄바꿈이 있어도 값이 깨지지 않는다", () => {
    const item = makeItem({ id: "q", type: "deadline", text: "A&B #1 100%", due: { date: "2026-12-09", raw: "" } });
    const raw = googleCalendarUrl(toCalendarEvent(item, { ...NOTICE, items: [item] }));
    expect(raw).not.toMatch(/\s/);
    expect(new URL(raw).searchParams.get("text")).toBe("[마감] A&B #1 100%");
  });

  it("설명이 너무 길면 줄여서 주소가 길어지지 않는다", () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      makeItem({ id: `t${i}`, type: "todo", text: `긴 할 일 문장 ${i} `.repeat(3) }),
    );
    const deadline = NOTICE.items[0];
    const raw = googleCalendarUrl(toCalendarEvent(deadline, { ...NOTICE, items: [deadline, ...many] }));
    expect(raw.length).toBeLessThan(6000);
    expect(new URL(raw).searchParams.get("details")!.endsWith("…")).toBe(true);
  });
});
