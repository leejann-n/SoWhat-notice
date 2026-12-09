// FR-09 날짜 해석과 검증. 시간대는 Asia/Seoul 고정.
import { TZDate } from "@date-fns/tz";
import { addDays, differenceInCalendarDays, format, getISODay } from "date-fns";

const ZONE = "Asia/Seoul";
const WEEKDAYS = "월화수목금토일"; // getISODay: 월=1 … 일=7
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_DAY = /(\d{1,2})\s*월\s*(\d{1,2})\s*일|(?<![\d/])(\d{1,2})\/(\d{1,2})(?![\d/])/;
const WRITTEN_YEAR = /\d{4}\s*[년.\-/]|\d{2}\s*년/;
// 일·월·연도를 숫자로 적은 흔적 ("15일", "12.15", "12월 중")
const OTHER_DATE_CLUE = /\d+\s*(?:일|월|년)|\d+\s*[.\-]\s*\d+/;
// 앞에 "주"·"달"이 붙지 않은 요일 ("다음 주 금요일", "매주 금요일"은 제외)
const BARE_WEEKDAY = /(?<![주달]\s*(?:중\s*)?)([월화수목금토일])요일/g;

function toSeoulDate(date: string): TZDate {
  const [year, month, day] = date.split("-").map(Number);
  return new TZDate(year, month - 1, day, ZONE);
}

const toIso = (date: Date) => format(date, "yyyy-MM-dd");

function isRealDate(date: string): boolean {
  return ISO_DATE.test(date) && toIso(toSeoulDate(date)) === date;
}

/** to - from (달력 날짜 수) */
export function daysBetween(from: string, to: string): number {
  return differenceInCalendarDays(toSeoulDate(to), toSeoulDate(from));
}

export function todayInSeoul(now: Date = new Date()): string {
  return toIso(new TZDate(now.getTime(), ZONE));
}

/** 비교용 'YYYY-MM-DD HH:mm' (서울) */
export function nowKey(now: Date): string {
  return format(new TZDate(now.getTime(), ZONE), "yyyy-MM-dd HH:mm");
}

/** 시간 없는 마감은 그날 23:59 */
export function dueKey(due: { date: string; time?: string }): string {
  return `${due.date} ${due.time ?? "23:59"}`;
}

/** 요일만 있으면 공지 날짜 이후(당일 포함) 가장 가까운 그 요일 (D16) */
function resolveWeekdayOnly(expr: string, noticeDate: string): string | null {
  if (MONTH_DAY.test(expr) || OTHER_DATE_CLUE.test(expr) || resolvePhrase(expr, noticeDate)) {
    return null;
  }
  const last = [...expr.matchAll(BARE_WEEKDAY)].at(-1);
  if (!last) return null;
  const notice = toSeoulDate(noticeDate);
  const offset = (WEEKDAYS.indexOf(last[1]) + 1 - getISODay(notice) + 7) % 7;
  return toIso(addDays(notice, offset));
}

/** 코드가 직접 계산하는 표현. 그 밖은 null */
export function resolveRelative(expr: string, noticeDate: string): string | null {
  return resolvePhrase(expr, noticeDate) ?? resolveWeekdayOnly(expr, noticeDate);
}

export function isWeekdayOnly(expr: string, noticeDate: string): boolean {
  return resolveWeekdayOnly(expr, noticeDate) !== null;
}

/** 오늘·내일·모레·N일 후·이번/다음 주 X요일 */
function resolvePhrase(expr: string, noticeDate: string): string | null {
  if (MONTH_DAY.test(expr)) return null; // 날짜가 직접 적혀 있으면 그 값이 우선

  const notice = toSeoulDate(noticeDate);
  const found: { index: number; offset: number }[] = [];
  const collect = (pattern: RegExp, offset: (match: RegExpMatchArray) => number) => {
    for (const match of expr.matchAll(pattern)) {
      found.push({ index: match.index, offset: offset(match) });
    }
  };

  collect(/오늘/g, () => 0);
  collect(/내일(?!\s*모레)/g, () => 1);
  collect(/모레/g, () => 2);
  collect(/(?<![\d월]\s*)(\d+)\s*일\s*(?:후|뒤)/g, (m) => Number(m[1]));
  collect(/(?<!다)(이번|금|다음|차)\s*주\s*([월화수목금토일])요일/g, (m) => {
    const week = m[1] === "다음" || m[1] === "차" ? 7 : 0;
    return week + WEEKDAYS.indexOf(m[2]) + 1 - getISODay(notice);
  });

  if (found.length === 0) return null;
  // 표현이 여럿이면 마지막 것이 마감 ("오늘부터 모레까지")
  const last = found.reduce((a, b) => (b.index > a.index ? b : a));
  return toIso(addDays(notice, last.offset));
}

/** 'YYYY-MM-DD' → '12/9(수)' */
export function formatMonthDay(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${month}/${day}(${weekdayOf(date)})`;
}

/** 마감 일시 → '12/10(목) 19:00' */
export function formatDue(due: { date: string; time?: string }): string {
  return `${formatMonthDay(due.date)}${due.time ? ` ${due.time}` : ""}`;
}

export function weekdayOf(date: string): string {
  return WEEKDAYS[getISODay(toSeoulDate(date)) - 1];
}

function weekdayMatches(raw: string, date: string): boolean {
  const written = [
    ...raw.matchAll(/[(（]\s*([월화수목금토일])(?:요일)?\s*[)）]|([월화수목금토일])요일/g),
  ].at(-1);
  if (!written) return true;
  return weekdayOf(date) === (written[1] ?? written[2]);
}

export interface DueCheck {
  date: string | null; // 검증에 실패해도 알 수 있는 값은 남긴다
  valid: boolean;
  ambiguous?: true; // 요일만 보고 짐작한 날짜
}

export function validateDue(
  dueRaw: string,
  dueDate: string | undefined,
  noticeDate: string,
): DueCheck {
  let date = resolveRelative(dueRaw, noticeDate);

  if (!date) {
    const monthDay = dueRaw.match(MONTH_DAY);
    date = dueDate && ISO_DATE.test(dueDate) ? dueDate : null;
    if (!date && monthDay) {
      const month = (monthDay[1] ?? monthDay[3]).padStart(2, "0");
      const day = (monthDay[2] ?? monthDay[4]).padStart(2, "0");
      date = `${noticeDate.slice(0, 4)}-${month}-${day}`;
    }
    // 연도 없는 날짜가 30일 넘게 과거면 다음 해
    if (date && monthDay && !WRITTEN_YEAR.test(dueRaw) && daysBetween(noticeDate, date) < -30) {
      date = `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;
    }
  }

  if (!date) return { date: null, valid: false };

  const diff = daysBetween(noticeDate, date);
  const valid = isRealDate(date) && weekdayMatches(dueRaw, date) && diff >= -7 && diff <= 365;
  return { date, valid, ...(isWeekdayOnly(dueRaw, noticeDate) && { ambiguous: true as const }) };
}

const TIME =
  /(오전|오후|새벽|아침|낮|저녁|밤)?\s*(?<!\d)(?:(\d{1,2}):(\d{2})|(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분|\s*(반))?)|(정오)|(자정)/g;

export function isTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** 원문 표현에 시각을 말하는 부분이 있는지. "시험"의 '시'는 세지 않도록 시·분은 숫자 뒤만 본다 */
export function hasTimeExpression(expr: string): boolean {
  return /\d\s*[시분]|:|정오|자정|오전|오후/.test(expr);
}

/** 원문 표현에서 시각 하나를 'HH:mm'으로. 애매하면 null (AI 값을 쓴다) */
export function parseTime(expr: string): string | null {
  const matches = [...expr.matchAll(TIME)];
  if (matches.length !== 1) return null;
  const [, period, colonHour, colonMinute, hourText, minuteText, half, noon, midnight] = matches[0];
  if (noon) return "12:00";
  if (midnight) return "23:59";
  if (hourText && !period) return null; // "7시"는 오전·오후를 알 수 없다

  let hour = Number(colonHour ?? hourText);
  const minute = Number(colonMinute ?? minuteText ?? (half ? 30 : 0));
  if (period === "밤" && hour === 12) return "23:59";
  if (period === "오전" || period === "새벽" || period === "아침") hour %= 12;
  else if (period === "낮") hour = hour < 6 ? hour + 12 : hour;
  else if (period && hour < 12) hour += 12;

  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return isTime(time) ? time : null;
}
