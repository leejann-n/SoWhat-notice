// 홈 화면(7.1·7.2, FR-18~23)에 필요한 계산. 순수 함수만 둔다.
import { weekDates } from "./calendar";
import { dueKey, todayInSeoul, weekdayOf } from "./dates";
import type { SortEntry } from "./sort";
import type { Item, ItemType, Notice } from "./types";

export interface HomeEntry extends SortEntry {
  noticeId: string;
  noticeTitle: string;
}

export interface HomeFilter {
  types: ItemType[]; // 비어 있으면 전체
  hideDone: boolean;
}

/** 완료를 체크할 수 있는 유형 (FR-20). 놓치면·금지는 완료 개념이 없다 */
export const isActionable = (item: Item) => item.type === "deadline" || item.type === "todo";

export function toEntries(notices: Notice[]): HomeEntry[] {
  return notices.flatMap((notice) =>
    notice.items.map((item) => ({
      item,
      noticeCreatedAt: notice.createdAt,
      noticeId: notice.id,
      noticeTitle: notice.title,
    })),
  );
}

export function filterEntries<T extends { item: Item }>(entries: T[], filter: HomeFilter): T[] {
  return entries.filter(
    ({ item }) =>
      (filter.types.length === 0 || filter.types.includes(item.type)) && !(filter.hideDone && item.done),
  );
}

export interface HomeSummary {
  today: {
    count: number; // 오늘 마감인데 아직 안 끝낸 마감·할 일
    nextTime: string | null; // 그중 가장 이른 것의 시각. 시각이 없으면 "오늘 중"
    nextDate: string | null; // count가 0일 때, 오늘 이후 가장 가까운 마감 날짜
  };
  week: {
    days: { date: string; count: number; isToday: boolean }[]; // 월~일
    total: number;
    done: number;
  };
  rate: { done: number; total: number };
}

export function summarize(entries: HomeEntry[], now: Date): HomeSummary {
  const today = todayInSeoul(now);
  const actionable = entries.map((e) => e.item).filter(isActionable);

  const pendingToday = actionable
    .filter((i) => !i.done && i.due?.date === today)
    .sort((a, b) => dueKey(a.due!).localeCompare(dueKey(b.due!)));

  const nextDate =
    pendingToday.length > 0
      ? null
      : (actionable
          .filter((i) => !i.done && i.due && i.due.date > today)
          .map((i) => i.due!.date)
          .sort()[0] ?? null);

  const days = weekDates(today).map((date) => ({
    date,
    count: actionable.filter((i) => i.due?.date === date).length,
    isToday: date === today,
  }));
  const weekItems = actionable.filter((i) => i.due && days.some((d) => d.date === i.due!.date));

  return {
    today: {
      count: pendingToday.length,
      nextTime: pendingToday.length > 0 ? (pendingToday[0].due!.time ?? "오늘 중") : null,
      nextDate,
    },
    week: { days, total: weekItems.length, done: weekItems.filter((i) => i.done).length },
    rate: { done: actionable.filter((i) => i.done).length, total: actionable.length },
  };
}

/** 오늘 마감 타일의 보조 글 */
export function todayTileLines(summary: HomeSummary): string[] {
  const { count, nextTime, nextDate } = summary.today;
  if (count > 0) return [`다음 마감 ${nextTime}`];
  const [, month, day] = (nextDate ?? "").split("-").map(Number);
  return ["오늘은 여유로워요", nextDate ? `다음 마감 ${month}/${day}` : "예정된 마감 없음"];
}

/** 인사 문구: 오늘 남은 일 → 이번 주 모두 완료 → 여유. 이름은 로그인한 경우에만 붙인다 */
export function greetingText(summary: HomeSummary, name?: string): string {
  if (summary.today.count > 0) {
    const text = `오늘 끝낼 일이 ${summary.today.count}개 남았어요`;
    return name ? `${name}님, ${text}` : text;
  }
  if (summary.week.total > 0 && summary.week.done === summary.week.total) return "이번 주 다 끝냈어요! 👏";
  return "오늘은 여유로운 날이에요";
}

/** 달력 막대 대상: 마감 유형 + 일시가 있는 항목. 날짜별로, 이른 시각 순 (시각 없으면 그날 끝) */
export function deadlinesByDate<T extends { item: Item }>(entries: T[]): Map<string, T[]> {
  const byDate = new Map<string, T[]>();
  for (const entry of entries) {
    const { item } = entry;
    if (item.type !== "deadline" || !item.due) continue;
    byDate.set(item.due.date, [...(byDate.get(item.due.date) ?? []), entry]);
  }
  for (const list of byDate.values()) {
    list.sort((a, b) => dueKey(a.item.due!).localeCompare(dueKey(b.item.due!)));
  }
  return byDate;
}

/** 날짜 칸에 보일 막대(최대 max개)와 넘친 개수 */
export function barsOf<T>(list: T[], max = 2): { shown: T[]; more: number } {
  return { shown: list.slice(0, max), more: Math.max(0, list.length - max) };
}

/** '12월 9일 (수) · 오늘 마감 2' */
export function dayHeading(date: string, today: string, count: number): string {
  const [, month, day] = date.split("-").map(Number);
  const label = `${month}월 ${day}일 (${weekdayOf(date)})`;
  if (count === 0) return `${label} · 마감 없음`;
  return `${label} · ${date === today ? "오늘 " : ""}마감 ${count}`;
}
