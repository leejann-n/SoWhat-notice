// FR-30 구글 캘린더 일정 본문 만들기와 동기화 계획. 순수 함수만 둔다.
import { isCalendarable, toCalendarEvent, type CalendarEvent, type CalendarNotice } from "./event";

export type ReminderKey = "30m" | "1d";
export const REMINDER_KEYS: readonly ReminderKey[] = ["30m", "1d"];
export const DEFAULT_REMINDERS: readonly ReminderKey[] = ["30m"];
export const CALENDAR_NAME = "그래서 뭐 해?";
export const ZONE = "Asia/Seoul";

export function parseReminders(value: unknown): ReminderKey[] {
  if (!Array.isArray(value)) return [...DEFAULT_REMINDERS];
  const keys = REMINDER_KEYS.filter((key) => value.includes(key));
  return keys;
}

export interface GoogleEventBody {
  summary: string;
  description: string;
  start: { date: string } | { dateTime: string; timeZone: string };
  end: { date: string } | { dateTime: string; timeZone: string };
  reminders: { useDefault: false; overrides: { method: "popup"; minutes: number }[] };
  extendedProperties: { private: { sowhat: "1"; itemId: string; fp: string } };
  status: "confirmed";
}

const isoDate = (compact: string) => `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
/** 서울 시각 + 오프셋. 대한민국은 서머타임이 없어 +09:00 고정이라, 구글이 timeZone을 어떻게 읽든 같은 순간이 된다 */
const isoDateTime = (compact: string) =>
  `${isoDate(compact)}T${compact.slice(9, 11)}:${compact.slice(11, 13)}:${compact.slice(13, 15)}+09:00`;

/**
 * 알림은 일정 시작 기준 몇 분 전이다.
 * 시간 일정은 시작이 마감 30분 전이라 "30분 전" = 0분, "하루 전" = 1440 + 30분.
 * 종일 일정은 그날 0시가 시작이라 "30분 전" = 그날 0시(0분), "하루 전" = 전날 0시(1440분).
 */
export function reminderMinutes(key: ReminderKey, allDay: boolean): number {
  if (key === "30m") return 0;
  return allDay ? 1440 : 1440 + 30;
}

/** 값이 같으면 같은 글이 되도록 키를 정렬해서 직렬화한다 */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export interface DesiredEvent {
  itemId: string;
  body: GoogleEventBody;
}

/** 날짜 있는 모든 마감을 구글 일정으로. 완료한 마감은 제목 앞에 ✓. hash는 서버가 넘기는 해시 함수 */
export function desiredEvents(
  notices: CalendarNotice[],
  options: { reminders: readonly ReminderKey[]; appOrigin: string; hash: (text: string) => string },
): DesiredEvent[] {
  const out: DesiredEvent[] = [];
  for (const notice of notices) {
    for (const item of notice.items) {
      if (!isCalendarable(item)) continue;
      out.push({ itemId: item.id, body: toGoogleBody(toCalendarEvent(item, notice), item.id, item.done, notice.id, options) });
    }
  }
  return out;
}

function toGoogleBody(
  event: CalendarEvent,
  itemId: string,
  done: boolean,
  noticeId: string,
  options: { reminders: readonly ReminderKey[]; appOrigin: string; hash: (text: string) => string },
): GoogleEventBody {
  const base = {
    summary: done ? `✓ ${event.title}` : event.title,
    description: `${event.description}\n\n앱에서 보기: ${options.appOrigin}/notice/${noticeId}`,
    start: event.allDay ? { date: isoDate(event.start) } : { dateTime: isoDateTime(event.start), timeZone: ZONE },
    end: event.allDay ? { date: isoDate(event.end) } : { dateTime: isoDateTime(event.end), timeZone: ZONE },
    reminders: {
      useDefault: false as const,
      overrides: options.reminders.map((key) => ({ method: "popup" as const, minutes: reminderMinutes(key, event.allDay) })),
    },
    status: "confirmed" as const,
  };
  const fp = options.hash(stableStringify(base));
  return { ...base, extendedProperties: { private: { sowhat: "1", itemId, fp } } };
}

export interface ExistingEvent {
  id: string;
  fp: string | null;
}

export interface SyncPlan<T> {
  create: T[];
  update: T[];
  remove: string[];
  unchanged: number;
}

/** 원하는 일정(id 포함)과 지금 캘린더에 있는 일정을 비교해 할 일을 정한다 */
export function planSync<T extends { id: string; body: GoogleEventBody }>(
  desired: T[],
  existing: ExistingEvent[],
): SyncPlan<T> {
  const have = new Map(existing.map((e) => [e.id, e]));
  const want = new Set(desired.map((d) => d.id));
  const plan: SyncPlan<T> = { create: [], update: [], remove: [], unchanged: 0 };
  for (const d of desired) {
    const current = have.get(d.id);
    if (!current) plan.create.push(d);
    else if (current.fp !== d.body.extendedProperties.private.fp) plan.update.push(d);
    else plan.unchanged += 1;
  }
  for (const e of existing) if (!want.has(e.id)) plan.remove.push(e.id);
  return plan;
}
