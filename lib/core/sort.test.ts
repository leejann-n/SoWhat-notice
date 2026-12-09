import { describe, expect, it } from "vitest";
import { sortItems } from "./sort";
import type { Item, ItemType } from "./types";

const NOW = new Date("2026-12-09T13:00:00+09:00");

const entry = (
  id: string,
  type: ItemType,
  opts: { date?: string; time?: string; done?: boolean; created?: string } = {},
) => ({
  noticeCreatedAt: opts.created ?? "2026-12-01T00:00:00Z",
  item: {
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
  } satisfies Item,
});

describe("sortItems (FR-18)", () => {
  const mixed = [
    entry("done-deadline", "deadline", { date: "2026-12-08", done: true }),
    entry("dont", "dont"),
    entry("todo-old", "todo", { created: "2026-12-02T00:00:00Z" }),
    entry("tomorrow", "deadline", { date: "2026-12-10", time: "09:00" }),
    entry("today-no-time", "deadline", { date: "2026-12-09" }),
    entry("overdue-today", "deadline", { date: "2026-12-09", time: "12:30" }),
    entry("risk", "risk"),
    entry("todo-new", "todo", { created: "2026-12-08T00:00:00Z" }),
    entry("overdue-yesterday", "deadline", { date: "2026-12-08" }),
    entry("today-evening", "deadline", { date: "2026-12-09", time: "23:00" }),
  ];

  it("섞인 10개: 지난 마감 → 임박순 → 마감 없는 할 일 → 놓치면·금지 → 완료", () => {
    expect(sortItems(mixed, NOW).map((e) => e.item.id)).toEqual([
      "overdue-yesterday",
      "overdue-today",
      "today-evening",
      "today-no-time",
      "tomorrow",
      "todo-new",
      "todo-old",
      "risk",
      "dont",
      "done-deadline",
    ]);
  });

  it("입력 배열을 바꾸지 않는다", () => {
    const before = mixed.map((e) => e.item.id);
    sortItems(mixed, NOW);
    expect(mixed.map((e) => e.item.id)).toEqual(before);
  });
});
