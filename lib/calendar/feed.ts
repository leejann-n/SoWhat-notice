// FR-31 구독 피드: 미완료 마감 + 최근 30일 안의 완료 마감. 순수 함수만 둔다.
import { daysBetween, todayInSeoul } from "@/lib/core/dates";
import type { Item } from "@/lib/core/types";
import { isCalendarable, toCalendarEvent, type CalendarEvent, type CalendarNotice } from "./event";
import { buildIcs } from "./ics";

export const DONE_KEEP_DAYS = 30;

/** 피드에 넣을 마감인지: 날짜가 있고, 완료했다면 마감일이 최근 30일 안 */
export function isInFeed(item: Item, now: Date): boolean {
  if (!isCalendarable(item)) return false;
  if (!item.done) return true;
  return daysBetween(item.due.date, todayInSeoul(now)) <= DONE_KEEP_DAYS;
}

export function feedEvents(notices: CalendarNotice[], now: Date): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const notice of notices) {
    for (const item of notice.items) {
      if (!isInFeed(item, now)) continue;
      const event = toCalendarEvent(item, notice);
      events.push(item.done ? { ...event, title: `✓ ${event.title}` } : event);
    }
  }
  return events.sort((a, b) => a.start.localeCompare(b.start) || a.uid.localeCompare(b.uid));
}

export function buildFeed(notices: CalendarNotice[], now: Date): string {
  return buildIcs(feedEvents(notices, now), now);
}
