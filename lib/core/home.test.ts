import { describe, expect, it } from "vitest";
import {
  barsOf,
  dayHeading,
  deadlinesByDate,
  filterEntries,
  greetingText,
  summarize,
  todayTileLines,
  toEntries,
  type HomeEntry,
} from "./home";
import type { Item, ItemType, Notice } from "./types";

// 시계는 2026-12-09(수) 13:00 서울로 고정한다
const NOW = new Date("2026-12-09T13:00:00+09:00");

const item = (
  id: string,
  type: ItemType,
  opts: { date?: string; time?: string; done?: boolean } = {},
): Item => ({
  id,
  type,
  text: id,
  due: opts.date ? { date: opts.date, time: opts.time, raw: "" } : undefined,
  evidence: null,
  needsReview: false,
  reviewReasons: [],
  origin: "ai",
  done: opts.done ?? false,
  memo: { links: [], facts: [] },
});

const entries = (...items: Item[]): HomeEntry[] =>
  items.map((i) => ({ item: i, noticeCreatedAt: "2026-12-01T00:00:00Z", noticeId: "n1", noticeTitle: "공지" }));

describe("toEntries", () => {
  it("모든 공지의 항목을 출처와 함께 펴 준다", () => {
    const notice = (id: string, title: string, items: Item[]): Notice => ({
      id,
      title,
      rawText: "",
      noticeDate: "2026-12-09",
      items,
      createdAt: `2026-12-0${id}T00:00:00Z`,
      updatedAt: "",
      source: "text",
    });
    const result = toEntries([notice("1", "가", [item("a", "todo")]), notice("2", "나", [item("b", "dont")])]);
    expect(result.map((e) => [e.item.id, e.noticeId, e.noticeTitle])).toEqual([
      ["a", "1", "가"],
      ["b", "2", "나"],
    ]);
    expect(result[1].noticeCreatedAt).toBe("2026-12-02T00:00:00Z");
  });
});

describe("filterEntries (FR-18)", () => {
  const all = entries(item("d", "deadline"), item("t", "todo", { done: true }), item("r", "risk"));

  it("유형과 완료 숨기기를 함께 적용한다", () => {
    const ids = (types: ItemType[], hideDone: boolean) =>
      filterEntries(all, { types, hideDone }).map((e) => e.item.id);
    expect(ids([], false)).toEqual(["d", "t", "r"]);
    expect(ids([], true)).toEqual(["d", "r"]);
    expect(ids(["todo"], false)).toEqual(["t"]);
    expect(ids(["todo"], true)).toEqual([]);
    expect(ids(["deadline", "risk"], false)).toEqual(["d", "r"]);
  });
});

describe("summarize (7.1 요약 타일)", () => {
  it("오늘 마감: 오늘 안 끝낸 마감·할 일만 세고, 다음 마감 시각은 가장 이른 것", () => {
    const s = summarize(
      entries(
        item("a", "deadline", { date: "2026-12-09", time: "23:00" }),
        item("b", "deadline", { date: "2026-12-09", time: "12:30" }),
        item("c", "deadline", { date: "2026-12-09", time: "09:00", done: true }),
        item("d", "deadline", { date: "2026-12-10", time: "19:00" }),
        item("e", "risk"),
      ),
      NOW,
    );
    expect(s.today.count).toBe(2);
    expect(s.today.nextTime).toBe("12:30");
    expect(todayTileLines(s)).toEqual(["다음 마감 12:30"]);
  });

  it("시간 없는 오늘 마감은 '오늘 중'", () => {
    const s = summarize(entries(item("a", "deadline", { date: "2026-12-09" })), NOW);
    expect(todayTileLines(s)).toEqual(["다음 마감 오늘 중"]);
  });

  it("오늘 마감이 0개면 여유로워요 + 가장 가까운 다음 마감 날짜", () => {
    const s = summarize(
      entries(
        item("a", "deadline", { date: "2026-12-18" }),
        item("b", "deadline", { date: "2026-12-10", time: "19:00" }),
        item("c", "deadline", { date: "2026-12-08" }), // 지난 마감은 '다음'이 아니다
      ),
      NOW,
    );
    expect(s.today.count).toBe(0);
    expect(todayTileLines(s)).toEqual(["오늘은 여유로워요", "다음 마감 12/10"]);
  });

  it("마감이 하나도 없으면 '예정된 마감 없음'", () => {
    const s = summarize(entries(item("a", "todo"), item("b", "deadline", { date: "2026-12-10", done: true })), NOW);
    expect(todayTileLines(s)).toEqual(["오늘은 여유로워요", "예정된 마감 없음"]);
  });

  it("이번 주는 월~일: 요일별 개수와 오늘 표시", () => {
    const s = summarize(
      entries(
        item("mon", "deadline", { date: "2026-12-07", done: true }),
        item("wed1", "deadline", { date: "2026-12-09" }),
        item("wed2", "todo", { date: "2026-12-09", done: true }),
        item("sun", "deadline", { date: "2026-12-13" }),
        item("next", "deadline", { date: "2026-12-14" }), // 다음 주 월요일
      ),
      NOW,
    );
    expect(s.week.days.map((d) => d.count)).toEqual([1, 0, 2, 0, 0, 0, 1]);
    expect(s.week.days.map((d) => d.isToday)).toEqual([false, false, true, false, false, false, false]);
    expect(s.week.total).toBe(4);
    expect(s.week.done).toBe(2);
  });

  it("완료율은 마감·할 일 전체 기준", () => {
    const s = summarize(
      entries(
        item("a", "deadline", { done: true }),
        item("b", "todo"),
        item("c", "todo", { done: true }),
        item("d", "risk"),
        item("e", "dont"),
      ),
      NOW,
    );
    expect(s.rate).toEqual({ done: 2, total: 3 });
  });
});

describe("greetingText (7.1 인사)", () => {
  const text = (list: HomeEntry[], name?: string) => greetingText(summarize(list, NOW), name);

  it("오늘 남은 일이 있으면 개수를 알려 준다. 게스트는 이름 없이", () => {
    const list = entries(
      item("a", "deadline", { date: "2026-12-09", time: "23:00" }),
      item("b", "todo", { date: "2026-12-09" }),
    );
    expect(text(list)).toBe("오늘 끝낼 일이 2개 남았어요");
    expect(text(list, "재은")).toBe("재은님, 오늘 끝낼 일이 2개 남았어요");
  });

  it("오늘 남은 일이 없고 이번 주 마감을 모두 끝냈으면 칭찬", () => {
    const list = entries(
      item("a", "deadline", { date: "2026-12-09", done: true }),
      item("b", "deadline", { date: "2026-12-11", done: true }),
    );
    expect(text(list)).toBe("이번 주 다 끝냈어요! 👏");
  });

  it("그 외에는 여유로운 날", () => {
    expect(text(entries(item("a", "deadline", { date: "2026-12-11" })))).toBe("오늘은 여유로운 날이에요");
    expect(text(entries(item("a", "todo")))).toBe("오늘은 여유로운 날이에요");
  });

  it("오늘 남은 일이 이번 주 완료보다 먼저다", () => {
    const list = entries(
      item("a", "deadline", { date: "2026-12-09" }),
      item("b", "deadline", { date: "2026-12-08", done: true }),
    );
    expect(text(list)).toBe("오늘 끝낼 일이 1개 남았어요");
  });
});

describe("달력용 묶기 (FR-21)", () => {
  const list = entries(
    item("late", "deadline", { date: "2026-12-09", time: "18:00" }),
    item("early", "deadline", { date: "2026-12-09", time: "09:00" }),
    item("noTime", "deadline", { date: "2026-12-09" }),
    item("tomorrow", "deadline", { date: "2026-12-10", time: "19:00" }),
    item("todo", "todo", { date: "2026-12-09" }), // 막대는 마감 유형만
    item("noDue", "deadline"),
    item("overdue", "deadline", { date: "2026-12-01" }),
  );

  it("마감 유형 + 일시가 있는 항목만 날짜별로, 이른 순으로 묶는다", () => {
    const by = deadlinesByDate(list);
    expect(by.get("2026-12-09")!.map((e) => e.item.id)).toEqual(["early", "late", "noTime"]);
    expect(by.get("2026-12-10")!.map((e) => e.item.id)).toEqual(["tomorrow"]);
    expect(by.get("2026-12-01")!.map((e) => e.item.id)).toEqual(["overdue"]);
    expect([...by.keys()]).not.toContain(undefined);
  });

  it("칸에는 최대 2개, 넘치면 +N", () => {
    const three = deadlinesByDate(list).get("2026-12-09")!;
    const bars = barsOf(three);
    expect(bars.shown.map((e) => e.item.id)).toEqual(["early", "late"]);
    expect(bars.more).toBe(1);
    expect(barsOf(three.slice(0, 2)).more).toBe(0);
  });

  it("선택한 날 제목", () => {
    expect(dayHeading("2026-12-09", "2026-12-09", 2)).toBe("12월 9일 (수) · 오늘 마감 2");
    expect(dayHeading("2026-12-10", "2026-12-09", 1)).toBe("12월 10일 (목) · 마감 1");
    expect(dayHeading("2026-12-11", "2026-12-09", 0)).toBe("12월 11일 (금) · 마감 없음");
  });
});
