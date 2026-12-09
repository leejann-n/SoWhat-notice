import { describe, expect, it } from "vitest";
import { makeItem, NOTICE } from "./fixtures";
import { toCalendarEvent } from "./event";
import { buildIcs, fold } from "./ics";

const NOW = new Date("2026-12-09T00:00:00Z");
const timed = toCalendarEvent(NOTICE.items[0], NOTICE);
const allDayItem = makeItem({ id: "a", type: "deadline", text: "종일 마감", due: { date: "2026-12-31", raw: "" } });
const allDay = toCalendarEvent(allDayItem, { ...NOTICE, items: [allDayItem] });

const ics = (event = timed) => buildIcs([event], NOW);
const lines = (text: string) => text.split("\r\n");

describe("buildIcs 형식", () => {
  it("모든 줄이 CRLF로 끝나고 LF 단독 줄바꿈이 없다", () => {
    const text = ics();
    expect(text.endsWith("\r\n")).toBe(true);
    expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("필수 필드를 갖춘다", () => {
    const text = ics();
    expect(text).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:/);
    expect(text).toContain("CALSCALE:GREGORIAN");
    expect(text).toContain("BEGIN:VEVENT");
    expect(text).toContain("UID:d1@sowhat.app");
    expect(text).toContain("DTSTAMP:20261209T000000Z");
    expect(text).toContain("SUMMARY:[마감] PRD 문서 제출");
    expect(text.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });

  it("BEGIN과 END가 짝이 맞는다", () => {
    const stack: string[] = [];
    for (const line of lines(ics())) {
      if (line.startsWith("BEGIN:")) stack.push(line.slice(6));
      if (line.startsWith("END:")) expect(stack.pop()).toBe(line.slice(4));
    }
    expect(stack).toEqual([]);
  });

  it("UID는 같은 입력이면 항상 같다(DTSTAMP가 달라도)", () => {
    const later = buildIcs([timed], new Date("2027-01-01T00:00:00Z"));
    const uid = (text: string) => lines(text).find((l) => l.startsWith("UID:"));
    expect(uid(later)).toBe(uid(ics()));
  });
});

describe("시간대와 일정", () => {
  it("시간 일정은 TZID Asia/Seoul로 쓰고 VTIMEZONE을 포함한다", () => {
    const text = ics();
    expect(text).toContain("DTSTART;TZID=Asia/Seoul:20261209T120000");
    expect(text).toContain("DTEND;TZID=Asia/Seoul:20261209T123000");
    expect(text).toContain("BEGIN:VTIMEZONE\r\nTZID:Asia/Seoul");
    expect(text).toContain("TZOFFSETTO:+0900");
  });

  it("종일 일정은 VALUE=DATE", () => {
    const text = ics(allDay);
    expect(text).toContain("DTSTART;VALUE=DATE:20261231");
    expect(text).toContain("DTEND;VALUE=DATE:20270101");
    expect(text).not.toContain("DTSTART;TZID");
  });

  it("알림이 하루 전·1시간 전 두 개(마감 시각 기준)", () => {
    const text = ics();
    expect(text.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(text).toContain("TRIGGER;RELATED=END:-P1D");
    expect(text).toContain("TRIGGER;RELATED=END:-PT1H");
    expect(text.match(/ACTION:DISPLAY/g)).toHaveLength(2);
  });

  it("종일 일정의 알림은 시작 기준", () => {
    expect(ics(allDay)).toContain("TRIGGER:-P1D");
  });
});

describe("이스케이프와 줄 접기", () => {
  it("설명의 줄바꿈·쉼표·세미콜론·역슬래시를 이스케이프한다", () => {
    const text = ics().replace(/\r\n /g, "");
    expect(text).toContain("DESCRIPTION:공지: 프로젝트 문서 제출 안내\\n\\n체크리스트\\n☐ ");
    const item = makeItem({ id: "e", type: "deadline", text: "a,b;c\\d", due: { date: "2026-12-09", raw: "" } });
    expect(ics(toCalendarEvent(item, { ...NOTICE, items: [item] }))).toContain("SUMMARY:[마감] a\\,b\\;c\\\\d");
  });

  it("모든 줄이 75바이트 이하이고 접으면 원래 문장으로 합쳐진다", () => {
    const longText = "가".repeat(80);
    const item = makeItem({ id: "l", type: "deadline", text: longText, due: { date: "2026-12-09", raw: "" } });
    const text = ics(toCalendarEvent(item, { ...NOTICE, items: [item] }));
    for (const line of lines(text)) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    const unfolded = text.replace(/\r\n[ \t]/g, "");
    expect(unfolded).toContain(`SUMMARY:[마감] ${longText}`);
  });

  it("fold는 글자(UTF-8) 중간에서 자르지 않는다", () => {
    const folded = fold("SUMMARY:" + "한".repeat(60));
    for (const part of folded.split("\r\n")) {
      expect(new TextDecoder("utf-8", { fatal: true }).decode(new TextEncoder().encode(part))).toBe(part);
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    }
    expect(folded.split("\r\n").slice(1).every((l) => l.startsWith(" "))).toBe(true);
  });

  it("짧은 줄은 그대로", () => {
    expect(fold("A:b")).toBe("A:b");
  });
});
