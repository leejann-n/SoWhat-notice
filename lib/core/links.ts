// FR-35 할 일 메모의 링크·핵심 정보 검증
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

export function verifyFacts(facts: Fact[], rawText: string): Fact[] {
  return facts
    .map(({ label, value }) => {
      const name = label.trim();
      const fits = name !== "" && [...name].length <= MAX_LABEL;
      return { label: fits ? name : "기타", value: value.trim() };
    })
    .filter(({ value }) => [...value].length <= MAX_VALUE && isGrounded(value, rawText))
    .slice(0, MAX_FACTS);
}
