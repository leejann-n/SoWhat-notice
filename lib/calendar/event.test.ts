import { describe, expect, it } from "vitest";
import { makeItem, NOTICE } from "./fixtures";
import { isCalendarable, toCalendarEvent } from "./event";

const deadline = NOTICE.items[0];

describe("isCalendarable", () => {
  it("날짜가 있는 마감만 true", () => {
    expect(isCalendarable(deadline)).toBe(true);
    expect(isCalendarable(NOTICE.items[1])).toBe(false);
    expect(isCalendarable(makeItem({ id: "a", type: "deadline", text: "날짜 없음" }))).toBe(false);
  });
});

describe("toCalendarEvent", () => {
  it("시간이 있으면 마감 30분 전 ~ 마감 시각", () => {
    const event = toCalendarEvent(deadline, NOTICE);
    expect(event.allDay).toBe(false);
    expect(event.start).toBe("20261209T120000");
    expect(event.end).toBe("20261209T123000");
    expect(event.title).toBe("[마감] PRD 문서 제출");
    expect(event.uid).toBe("d1@sowhat.app");
  });

  it("자정 직후 마감은 전날로 넘어간다", () => {
    const item = makeItem({ id: "m", type: "deadline", text: "자정", due: { date: "2026-12-10", time: "00:10", raw: "" } });
    const event = toCalendarEvent(item, { ...NOTICE, items: [item] });
    expect(event.start).toBe("20261209T234000");
    expect(event.end).toBe("20261210T001000");
  });

  it("시간이 없으면 종일 일정(끝은 다음 날)", () => {
    const item = makeItem({ id: "a", type: "deadline", text: "종일", due: { date: "2026-12-31", raw: "" } });
    const event = toCalendarEvent(item, { ...NOTICE, items: [item] });
    expect(event.allDay).toBe(true);
    expect(event.start).toBe("20261231");
    expect(event.end).toBe("20270101");
  });

  it("설명에 같은 공지의 체크리스트가 들어간다(자기 자신 제외, 완료 표시)", () => {
    const { description } = toCalendarEvent(deadline, NOTICE);
    expect(description).toContain("프로젝트 문서 제출 안내");
    expect(description).toContain("☐ 제목을 [이름] 프로젝트 문서 제출 형식으로 쓰기");
    expect(description).toContain("☑ PDF로 제출하기");
    expect(description).toContain("놓치면 · 늦으면 이후 과정 참여가 어려워요");
    expect(description).toContain("금지 · 제출 이후 개발 시작하지 않기");
    expect(description).not.toContain("PRD 문서 제출");
  });
});

describe("toCalendarEvent 오류", () => {
  it("날짜 없는 항목은 거부한다", () => {
    expect(() => toCalendarEvent(NOTICE.items[1], NOTICE)).toThrow(RangeError);
  });
});
