// FR-36·37 챗봇의 순수 로직: 항목 요약, 검색 도구, 답변 검증, 추천 질문, 요청에 실을 공지 고르기.
import { addDays, startOfWeek } from "./calendar";
import { dueKey, todayInSeoul, weekdayOf } from "./dates";
import { findEvidence } from "./evidence";
import type { Item, ItemType, Notice } from "./types";

export const NOT_FOUND_TEXT = "추가한 공지에서 찾지 못했어요";
export const OFF_TOPIC_TEXT = "저는 추가한 공지에 대해서만 답할 수 있어요";
export const CHECK_CARDS_TEXT = "아래 카드를 확인해 주세요";
/** 거절 문구 뒤에 붙이는 안내. 있다/없다를 단정하지 않는다 (D55) */
export const NOT_FOUND_HINT = "공지에 없는 일정은 원래 일정표나 담당자에게 확인해 주세요.";

/** 챗봇이 보는 항목 요약 (게스트는 브라우저가 보낸다) */
export interface ItemLite {
  id: string;
  noticeId: string;
  noticeTitle: string;
  type: ItemType;
  text: string;
  due?: { date: string; time?: string };
  done: boolean;
  facts: { label: string; value: string }[];
}

export function toItemLite(notice: Pick<Notice, "id" | "title">, item: Item): ItemLite {
  return {
    id: item.id,
    noticeId: notice.id,
    noticeTitle: notice.title,
    type: item.type,
    text: item.text,
    ...(item.due && { due: { date: item.due.date, ...(item.due.time && { time: item.due.time }) } }),
    done: item.done,
    facts: item.memo.facts.map(({ label, value }) => ({ label, value })),
  };
}

export const toItemLites = (notices: Notice[]): ItemLite[] =>
  notices.flatMap((notice) => notice.items.map((item) => toItemLite(notice, item)));

// ── 오늘 ────────────────────────────────────────────────────────────────

export interface TodayInfo {
  date: string;
  weekday: string;
  time: string; // 'HH:mm'
  weekStart: string; // 이번 주 월요일
  weekEnd: string; // 이번 주 일요일
}

export function describeToday(now: Date): TodayInfo {
  const date = todayInSeoul(now);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  const weekStart = startOfWeek(date);
  return { date, weekday: weekdayOf(date), time, weekStart, weekEnd: addDays(weekStart, 6) };
}

// ── search_items 도구 ───────────────────────────────────────────────────

export interface SearchParams {
  from?: string;
  to?: string;
  types?: ItemType[];
  keyword?: string;
  done?: boolean;
}

export const SEARCH_LIMIT = 30;

const haystackOf = (item: ItemLite) =>
  [item.text, item.noticeTitle, ...item.facts.flatMap((f) => [f.label, f.value])].join(" ").toLowerCase();

/** 기간·유형·키워드·완료 여부로 거른다. 기간을 주면 날짜 있는 항목만, 날짜순으로 돌려준다 */
export function searchItems(items: ItemLite[], params: SearchParams): ItemLite[] {
  const terms = (params.keyword ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const ranged = params.from !== undefined || params.to !== undefined;
  const found = items.filter((item) => {
    if (params.types?.length && !params.types.includes(item.type)) return false;
    if (params.done !== undefined && item.done !== params.done) return false;
    if (ranged) {
      if (!item.due) return false;
      if (params.from && item.due.date < params.from) return false;
      if (params.to && item.due.date > params.to) return false;
    }
    if (terms.length > 0) {
      const text = haystackOf(item);
      if (!terms.every((term) => text.includes(term))) return false;
    }
    return true;
  });
  return sortByDue(found).slice(0, SEARCH_LIMIT);
}

/** 날짜 있는 항목을 일시순으로 앞에, 없는 항목은 원래 순서로 뒤에 */
export function sortByDue<T extends { due?: { date: string; time?: string } }>(list: T[]): T[] {
  const dated = list.filter((i) => i.due).sort((a, b) => dueKey(a.due!).localeCompare(dueKey(b.due!)));
  return [...dated, ...list.filter((i) => !i.due)];
}

// ── 답변 검증 (FR-37) ────────────────────────────────────────────────────

export interface ChatCitation {
  notice_id: string;
  quote: string;
}

export interface ChatAnswer {
  text: string;
  item_ids: string[];
  citations: ChatCitation[];
}

/** 문장 속 날짜: '12월 9일', '12/9'. 시각(12:30)이나 분수·경로는 잡지 않는다 */
export function extractDates(text: string): { month: number; day: number }[] {
  const found: { month: number; day: number }[] = [];
  const patterns = [/(\d{1,2})\s*월\s*(\d{1,2})\s*일/g, /(?<![\d/.:])(\d{1,2})\/(\d{1,2})(?![\d/:])/g];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const month = Number(match[1]);
      const day = Number(match[2]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) found.push({ month, day });
    }
  }
  return found;
}

/** 문장에 나온 날짜 중 연결된 카드의 날짜에 없는 것 ('M/D'). 카드가 없으면 모든 날짜가 확인 불가 */
export function mismatchedDates(text: string, cards: ItemLite[]): string[] {
  const allowed = new Set(
    cards.flatMap((card) => {
      if (!card.due) return [];
      const [, month, day] = card.due.date.split("-").map(Number);
      return [`${month}/${day}`];
    }),
  );
  return extractDates(text)
    .map(({ month, day }) => `${month}/${day}`)
    .filter((date) => !allowed.has(date));
}

/** AI가 낸 날것의 답. query_kind·reference_id는 코드가 '참고' 카드를 검사하는 데 쓰고 화면에는 보내지 않는다 */
export interface RawAnswer extends ChatAnswer {
  /** 질문이 기간(이번 주·내일·12월 …)을 물었는지, 주제(시험 언제야?)를 물었는지 */
  query_kind?: "period" | "topic";
  /** 문장에서 '참고'로 붙인 카드의 id. 없으면 빈 값 */
  reference_id?: string;
}

const REFERENCE_WORD = "참고";

/**
 * '참고' 카드 검사 (D40). 참고 카드는 질문이 기간일 때만, 오늘 이후 가장 가까운 미완료 마감 1개만 허용한다.
 * 맞지 않으면 그 카드를 빼고 문장에서 '참고'가 든 문장도 지운다.
 */
export function dropInvalidReference(raw: RawAnswer, items: ItemLite[], today: string): ChatAnswer {
  const { query_kind, reference_id, ...answer } = raw;
  if (!reference_id || !answer.item_ids.includes(reference_id)) return answer;

  const nearest = sortByDue(
    items.filter((i) => i.type === "deadline" && !i.done && i.due !== undefined && i.due.date >= today),
  )[0];
  if (query_kind === "period" && nearest?.id === reference_id) return answer;

  const sentences = answer.text.split(/(?<=[.!?。])\s+/).filter((sentence) => !sentence.includes(REFERENCE_WORD));
  return {
    ...answer,
    text: sentences.join(" ").trim() || NOT_FOUND_TEXT,
    item_ids: answer.item_ids.filter((id) => id !== reference_id),
  };
}

export interface VerifiedAnswer {
  text: string;
  item_ids: string[];
  citations: ChatCitation[];
  /** 문장 날짜가 카드와 다른 것들 */
  badDates: string[];
}

/**
 * AI가 낸 답을 저장된 데이터로 걸러 낸다.
 * - item_ids: 내 항목에 실제로 있는 것만(중복 제거), 날짜순
 * - citations: 받은 원문에서 인용문을 찾은 것만. 원문에 적힌 그대로의 문장으로 바꾼다
 */
export function verifyAnswer(
  rawAnswer: RawAnswer,
  items: ItemLite[],
  notices: { id: string; rawText: string }[],
  today?: string,
): VerifiedAnswer {
  const raw = today === undefined ? rawAnswer : dropInvalidReference(rawAnswer, items, today);
  const byId = new Map(items.map((i) => [i.id, i]));
  const ids = [...new Set(raw.item_ids)].filter((id) => byId.has(id));
  const cards = sortByDue(ids.map((id) => byId.get(id)!));

  const rawOf = new Map(notices.map((n) => [n.id, n.rawText]));
  const citations: ChatCitation[] = [];
  for (const { notice_id, quote } of raw.citations) {
    const rawText = rawOf.get(notice_id);
    const found = rawText === undefined ? null : findEvidence(rawText, quote);
    if (found && !citations.some((c) => c.notice_id === notice_id && c.quote === found.quote)) {
      citations.push({ notice_id, quote: found.quote });
    }
  }
  return {
    text: raw.text,
    item_ids: cards.map((c) => c.id),
    citations,
    badDates: mismatchedDates(raw.text, cards),
  };
}

/** 검증을 마친 답. 날짜가 계속 다르면 문장을 대신한다 */
export function settleAnswer(verified: VerifiedAnswer): ChatAnswer {
  const { badDates, ...answer } = verified;
  if (badDates.length === 0) return answer;
  return { ...answer, text: answer.item_ids.length > 0 ? CHECK_CARDS_TEXT : NOT_FOUND_TEXT };
}

/**
 * 근거 없는 답 막기 (D55). 검증을 통과한 카드와 인용이 모두 0개인 답은 모델이 쓴 문장을 보여 주지 않는다.
 * 정해진 거절 문구(그 문구 그대로면 손대지 않는다)로 바꾸고, 못 찾은 경우에는 안내 한 줄을 덧붙인다.
 * "다음 달 시험은 없어요"처럼 존재를 단정하는 말은 근거가 없으므로 어떤 경우에도 남기지 않는다.
 */
export function refuseWithoutEvidence(answer: ChatAnswer): { answer: ChatAnswer; replaced: boolean } {
  if (answer.item_ids.length > 0 || answer.citations.length > 0) return { answer, replaced: false };
  if (answer.text === NOT_FOUND_TEXT || answer.text === OFF_TOPIC_TEXT) return { answer, replaced: false };
  const text = answer.text.startsWith(OFF_TOPIC_TEXT) ? OFF_TOPIC_TEXT : `${NOT_FOUND_TEXT}. ${NOT_FOUND_HINT}`;
  return { answer: { ...answer, text }, replaced: true };
}

// ── 화면: 출처 칩 ────────────────────────────────────────────────────────

/** 인용문이 가리키는 항목 (결과 화면의 하이라이트로 가기 위해). 근거가 겹치는 항목, 없으면 null */
export function itemForCitation(notice: Notice, citation: ChatCitation, preferIds: string[] = []): string | null {
  const found = findEvidence(notice.rawText, citation.quote);
  if (!found) return null;
  const overlaps = (item: Item) =>
    item.evidence !== null && item.evidence.start < found.end && found.start < item.evidence.end;
  const hits = notice.items.filter(overlaps);
  return (hits.find((i) => preferIds.includes(i.id)) ?? hits[0])?.id ?? null;
}

export interface SourceChip {
  key: string;
  label: string;
  /** 마우스를 올리거나 낭독할 때 쓰는 긴 설명 */
  title: string;
  href: string;
}

/**
 * 답 아래 출처 칩. 인용문마다 "❝ 근거 n"(누르면 그 공지의 하이라이트로),
 * 인용이 없는 공지는 제목 칩 하나. 공지가 지워졌으면 만들지 않는다.
 */
export function sourceChips(notices: Notice[], answer: Pick<ChatAnswer, "item_ids" | "citations">): SourceChip[] {
  const byId = new Map(notices.map((n) => [n.id, n]));
  const chips: SourceChip[] = [];
  const covered = new Set<string>();
  answer.citations.forEach((citation, index) => {
    const notice = byId.get(citation.notice_id);
    if (!notice) return;
    covered.add(notice.id);
    const itemId = itemForCitation(notice, citation, answer.item_ids);
    chips.push({
      key: `c${index}`,
      label: `❝ 근거 ${chips.length + 1}`,
      title: `${notice.title}: ${citation.quote}`,
      href: `/notice/${notice.id}${itemId ? `?item=${encodeURIComponent(itemId)}` : ""}`,
    });
  });
  const cardNotices = new Set(
    notices.filter((n) => n.items.some((i) => answer.item_ids.includes(i.id))).map((n) => n.id),
  );
  for (const id of cardNotices) {
    if (covered.has(id)) continue;
    const notice = byId.get(id)!;
    chips.push({ key: `n${id}`, label: notice.title.trim() || "제목 없는 공지", title: `${notice.title} 결과 화면`, href: `/notice/${id}` });
  }
  return chips;
}

// ── 추천 질문 ────────────────────────────────────────────────────────────

/** 저장된 일정에 맞춘 4개. 오늘 끝낼 마감이 있으면 "오늘 끝내야 할 거 뭐야?"가 맨 위 */
export function suggestQuestions(notices: Notice[], now: Date): string[] {
  const today = todayInSeoul(now);
  const hasToday = notices.some((n) =>
    n.items.some((i) => (i.type === "deadline" || i.type === "todo") && !i.done && i.due?.date === today),
  );
  const latest = [...notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const title = latest?.title.trim();
  const list = [
    ...(hasToday ? ["오늘 끝내야 할 거 뭐야?"] : []),
    "이번 주 마감 알려줘",
    "놓치면 안 되는 거 있어?",
    ...(title ? [`${title}에서 뭘 해야 해?`] : []),
    "다음 주에는 뭐 있어?",
    "아직 안 끝낸 마감 알려줘",
  ];
  return [...new Set(list)].slice(0, 4);
}

// ── 요청에 실을 원문 고르기 (게스트) ────────────────────────────────────────

const tokensOf = (text: string) =>
  [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])];

/**
 * 질문과 가까운 공지의 원문만 고른다. 전체 원문을 매번 보내지 않으려고(Vercel 4.5MB 제한).
 * 점수 = 질문(과 직전 사용자 말)의 낱말이 공지 제목·항목·원문에 나오는 개수. 0점은 보내지 않는다.
 */
export function selectRelevantNotices(
  notices: Notice[],
  question: string,
  previousQuestions: string[] = [],
  limits: { maxNotices: number; maxChars: number } = { maxNotices: 3, maxChars: 30_000 },
): { id: string; rawText: string }[] {
  const terms = tokensOf([question, ...previousQuestions.slice(-1)].join(" "));
  const scored = notices
    .map((notice) => {
      const text = [notice.title, ...notice.items.map((i) => i.text), notice.rawText].join(" ").toLowerCase();
      return { notice, score: terms.filter((term) => text.includes(term)).length };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || b.notice.createdAt.localeCompare(a.notice.createdAt));

  const picked: { id: string; rawText: string }[] = [];
  let total = 0;
  for (const { notice } of scored) {
    if (picked.length >= limits.maxNotices) break;
    if (total + notice.rawText.length > limits.maxChars) continue;
    picked.push({ id: notice.id, rawText: notice.rawText });
    total += notice.rawText.length;
  }
  return picked;
}
