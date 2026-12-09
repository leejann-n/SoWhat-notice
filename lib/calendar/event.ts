// FR-29 마감 항목 → 캘린더 일정. .ics와 구글 링크가 같은 값을 쓴다. 순수 함수만 둔다.
import { TZDate } from "@date-fns/tz";
import { addDays, addMinutes, format } from "date-fns";
import type { Due, Item, Notice } from "@/lib/core/types";

const ZONE = "Asia/Seoul";
/** 일정은 마감 30분 전에 시작해 마감 시각에 끝난다 */
export const LEAD_MINUTES = 30;
export const UID_DOMAIN = "sowhat.app";

export interface CalendarEvent {
  uid: string;
  title: string;
  description: string;
  allDay: boolean;
  /** 종일: 'YYYYMMDD' / 시간: 'YYYYMMDDTHHmmss' (서울 시각) */
  start: string;
  /** 종일은 다음 날(끝 날짜는 포함하지 않는 규칙) */
  end: string;
}

export type CalendarNotice = Pick<Notice, "id" | "title" | "items">;
type DatedItem = Item & { due: Due };

/** 캘린더에 넣을 수 있는 항목: 날짜가 있는 마감 */
export function isCalendarable(item: Item): item is DatedItem {
  return item.type === "deadline" && Boolean(item.due?.date);
}

const compactDate = (d: Date) => format(d, "yyyyMMdd");
const compactDateTime = (d: Date) => format(d, "yyyyMMdd'T'HHmmss");

function seoul(date: string, time = "00:00"): TZDate {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return new TZDate(y, m - 1, d, h, mi, 0, 0, ZONE);
}

/** 같은 공지의 체크리스트. 마감 자신은 빼고, 완료는 ☑ */
function describe(item: Item, notice: CalendarNotice): string {
  const others = notice.items.filter((i) => i.id !== item.id);
  const checks = others.filter((i) => i.type === "todo" || i.type === "deadline");
  const notes = others.filter((i) => i.type === "risk" || i.type === "dont");
  const out = [`공지: ${notice.title.trim() || "제목 없는 공지"}`];
  if (checks.length > 0) {
    out.push("", "체크리스트", ...checks.map((i) => `${i.done ? "☑" : "☐"} ${i.text}`));
  }
  if (notes.length > 0) {
    out.push("", ...notes.map((i) => `${i.type === "risk" ? "놓치면" : "금지"} · ${i.text}`));
  }
  return out.join("\n");
}

/** 날짜 없는 항목은 만들 수 없다. 먼저 isCalendarable로 걸러서 부른다 */
export function toCalendarEvent(item: Item, notice: CalendarNotice): CalendarEvent {
  if (!isCalendarable(item)) throw new RangeError("날짜가 있는 마감만 캘린더 일정으로 바꿀 수 있어요");
  const { date, time } = item.due;
  const base = {
    uid: `${item.id}@${UID_DOMAIN}`,
    title: `[마감] ${item.text}`,
    description: describe(item, notice),
  };
  if (!time) {
    return { ...base, allDay: true, start: compactDate(seoul(date)), end: compactDate(addDays(seoul(date), 1)) };
  }
  const end = seoul(date, time);
  return {
    ...base,
    allDay: false,
    start: compactDateTime(addMinutes(end, -LEAD_MINUTES)),
    end: compactDateTime(end),
  };
}
