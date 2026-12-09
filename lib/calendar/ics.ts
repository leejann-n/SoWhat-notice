// FR-29 iCalendar(RFC 5545) 문자열 만들기. 순수 함수만 둔다.
import type { CalendarEvent } from "./event";

const CRLF = "\r\n";
const MAX_OCTETS = 75;
const encoder = new TextEncoder();

/** TEXT 값 이스케이프: \ ; , 줄바꿈 */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** 한 줄이 75바이트(UTF-8)를 넘으면 CRLF + 공백으로 접는다. 글자 중간에서는 자르지 않는다 */
export function fold(line: string): string {
  if (encoder.encode(line).length <= MAX_OCTETS) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  let limit = MAX_OCTETS;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
      limit = MAX_OCTETS - 1; // 이어지는 줄은 맨 앞 공백이 1바이트
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join(CRLF + " ");
}

/** 대한민국은 서머타임이 없어 +0900 고정 */
const TIMEZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Asia/Seoul",
  "BEGIN:STANDARD",
  "DTSTART:19700101T000000",
  "TZOFFSETFROM:+0900",
  "TZOFFSETTO:+0900",
  "TZNAME:KST",
  "END:STANDARD",
  "END:VTIMEZONE",
];

function alarm(trigger: string, description: string): string[] {
  return ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(description)}`, trigger, "END:VALARM"];
}

function vevent(event: CalendarEvent, stamp: string): string[] {
  // 시간 일정은 시작이 마감 30분 전이라 알림은 끝(마감 시각) 기준으로 건다
  const related = event.allDay ? "TRIGGER" : "TRIGGER;RELATED=END";
  return [
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${stamp}`,
    event.allDay ? `DTSTART;VALUE=DATE:${event.start}` : `DTSTART;TZID=Asia/Seoul:${event.start}`,
    event.allDay ? `DTEND;VALUE=DATE:${event.end}` : `DTEND;TZID=Asia/Seoul:${event.end}`,
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    ...alarm(`${related}:-P1D`, "마감 하루 전이에요"),
    ...alarm(`${related}:-PT1H`, "마감 1시간 전이에요"),
    "END:VEVENT",
  ];
}

const utcStamp = (now: Date) => now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

/** 일정 목록 → .ics 전체 문자열. DTSTAMP만 now에 따라 바뀌고 UID는 항목 ID로 고정 */
export function buildIcs(events: CalendarEvent[], now: Date): string {
  const stamp = utcStamp(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SoWhat//Notice Deadlines//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...TIMEZONE,
    ...events.flatMap((event) => vevent(event, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join(CRLF) + CRLF;
}
