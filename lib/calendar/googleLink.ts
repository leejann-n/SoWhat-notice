// FR-29 구글 캘린더 "일정 추가" 링크. 순수 함수만 둔다.
import type { CalendarEvent } from "./event";

const BASE = "https://calendar.google.com/calendar/render";
/** 주소가 너무 길어지지 않게 설명을 줄인다(한글 1자가 인코딩되면 9글자) */
export const DETAILS_MAX = 400;

export function googleCalendarUrl(event: CalendarEvent): string {
  const details =
    event.description.length > DETAILS_MAX ? `${event.description.slice(0, DETAILS_MAX - 1)}…` : event.description;
  const params = [
    "action=TEMPLATE",
    `text=${encodeURIComponent(event.title)}`,
    `dates=${event.start}/${event.end}`,
    "ctz=Asia/Seoul",
    `details=${encodeURIComponent(details)}`,
  ];
  return `${BASE}?${params.join("&")}`;
}
