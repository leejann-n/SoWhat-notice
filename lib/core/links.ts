// FR-35 할 일 메모의 링크·핵심 정보 검증
import { isWeekdayOnly, parseTime, validateDue, weekdayOf } from "./dates";
import { findEvidence } from "./evidence";
import type { Memo } from "./types";

type Link = Memo["links"][number];
type Fact = Memo["facts"][number];

const MAX_LINKS = 3;
const MAX_FACTS = 6;
const MAX_VALUE = 40;
const MAX_LABEL = 10; // D2
const CONNECTORS = new Set(["또는", "혹은", "및", "그리고", "이나"]);

// 주소 뒤에 올 수 있는 것: 끝, 공백, 닫는 부호, 문장 끝 부호, 한글 조사
const URL_END = /^(?:$|\s|[<>"'`「」『』“”‘’()\]},]|[.!?:;]+(?:\s|$))/;

function appearsAsUrl(url: string, rawText: string): boolean {
  for (let at = rawText.indexOf(url); at >= 0; at = rawText.indexOf(url, at + 1)) {
    const rest = rawText.slice(at + url.length);
    if (URL_END.test(rest)) return true;
    if (/^[가-힣]/.test(rest) && !/[/=]$/.test(url)) return true;
  }
  return false;
}

function httpHost(url: string): string | null {
  if (!/^https?:\/\/\S+$/i.test(url)) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

export function verifyLinks(links: Link[], rawText: string): Link[] {
  const verified = new Map<string, Link>();
  for (const { url, label } of links) {
    const host = httpHost(url);
    if (!host || verified.has(url) || !appearsAsUrl(url, rawText)) continue;
    verified.set(url, { url, label: label.trim() || host });
  }
  return [...verified.values()].slice(0, MAX_LINKS);
}

const numbers = (text: string): string[] =>
  text.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:[.:-]\d+)*/g) ?? [];

/** 값의 숫자와 낱말(2자 이상)이 모두 원문에 있어야 한다 */
function isGrounded(value: string, rawText: string): boolean {
  const rawNumbers = new Set(numbers(rawText));
  const words = value.match(/[가-힣]+|[A-Za-z]+/g) ?? [];
  const found = numbers(value);
  if (words.length + found.length === 0) return false;
  const raw = rawText.toLowerCase();
  return (
    found.every((n) => rawNumbers.has(n)) &&
    words.every((w) => w.length < 2 || CONNECTORS.has(w) || raw.includes(w.toLowerCase()))
  );
}

// 값 전체가 날짜·시각인 형태: "12/10(목) 19:00", "12월 10일 오후 7시", "19:00"
const DATE_VALUE =
  /^(?:(\d{4})\s*[.년]\s*)?(?:(\d{1,2})\s*[/월]\s*(\d{1,2})\s*일?)?\s*(?:[(（]\s*([월화수목금토일])(?:요일)?\s*[)）])?\s*((?:(?:오전|오후|새벽|아침|낮|저녁|밤)\s*)?(?:\d{1,2}:\d{2}|\d{1,2}\s*시(?:\s*\d{1,2}\s*분|\s*반)?)|정오|자정)?$/;
const RELATIVE = /오늘|내일|모레|(?:이번|다음)\s*주|\d+\s*일\s*(?:후|뒤)/;

function matchDateValue(value: string): RegExpMatchArray | null {
  const match = value.replace(/^(\d{4})-(\d{2})-(\d{2})/, "$1년 $2월 $3일").match(DATE_VALUE);
  return match && (match[2] || match[5]) ? match : null;
}

/**
 * 원문 표현이 원문에 있는지. 잘라 와서 뜻이 달라지면 아니다:
 * 더 긴 숫자의 뒷부분("12월" 속 "2월"), "다음 주 금요일" 속 "금요일"
 */
function isQuoted(raw: string, rawText: string, noticeDate: string): boolean {
  const found = findEvidence(rawText, raw);
  if (!found) return false;
  const before = rawText.slice(0, found.start);
  if (/^\d/.test(found.quote) && /\d$/.test(before)) return false;
  return !(isWeekdayOnly(raw, noticeDate) && /[주달]\s*(?:중\s*)?$/.test(before));
}

/** 원문 표현으로 다시 계산한 날짜·시각이 값과 같아야 한다(D8) */
function isSameDateTime(match: RegExpMatchArray, raw: string, noticeDate: string): boolean {
  const [, year, month, day, weekday, time] = match;
  if (month) {
    const { date, valid } = validateDue(raw, undefined, noticeDate);
    if (!date || !valid) return false;
    const [y, m, d] = date.split("-").map(Number);
    if (m !== Number(month) || d !== Number(day) || (year && y !== Number(year))) return false;
    if (weekday && weekday !== weekdayOf(date)) return false;
  }
  if (time) {
    const expected = parseTime(raw);
    if (!expected || parseTime(time) !== expected) return false;
  }
  return true;
}

export function verifyFacts(
  facts: (Fact & { raw?: string | null })[],
  rawText: string,
  noticeDate: string,
): Fact[] {
  const isVerified = (value: string, raw: string | null | undefined) => {
    if ([...value].length > MAX_VALUE) return false;
    const dateValue = matchDateValue(value);
    if (dateValue) {
      return Boolean(raw) && isQuoted(raw!, rawText, noticeDate) && isSameDateTime(dateValue, raw!, noticeDate);
    }
    // "내일" 같은 말은 며칠 뒤에 보면 틀린다
    return !RELATIVE.test(value) && isGrounded(value, rawText);
  };

  return facts
    .map(({ label, value, raw }) => {
      const name = label.trim();
      const fits = name !== "" && [...name].length <= MAX_LABEL;
      return { label: fits ? name : "기타", value: value.trim(), raw };
    })
    .filter(({ value, raw }) => isVerified(value, raw))
    .map(({ label, value }) => ({ label, value }))
    .slice(0, MAX_FACTS);
}
