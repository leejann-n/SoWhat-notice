// FR-16 항목 편집·삭제·추가 (순수 함수). 화면은 이 함수로 만든 새 목록을 저장소에 넘긴다.
import type { Due, Item, ItemType } from "./types";

export const TYPE_ORDER: ItemType[] = ["deadline", "todo", "risk", "dont"];

export interface Draft {
  type: ItemType;
  text: string;
  detail?: string;
  /** 'YYYY-MM-DD' 또는 빈 값 */
  date?: string;
  /** 'HH:mm' 또는 빈 값 */
  time?: string;
}

export function validateDraft(draft: Draft): { canSave: boolean; dueError: string | null } {
  const dueError = draft.type === "deadline" && !draft.date ? "마감 일시를 넣어 주세요" : null;
  return { canSave: draft.text.trim().length > 0 && dueError === null, dueError };
}

/** 사람이 고른 날짜·시각으로 Due를 만든다. raw에는 화면에 보이던 짧은 표현을 둔다 */
export function makeDue(date?: string, time?: string): Due | undefined {
  if (!date) return undefined;
  const [, month, day] = date.split("-").map(Number);
  const md = `${month}/${day}`;
  return time ? { date, time, raw: `${md} ${time}` } : { date, raw: md };
}

const clean = (value?: string) => value?.trim() || undefined;

/** 항목을 고친다. 고친 항목은 확인 필요를 푼다 */
export function editItem(items: Item[], id: string, draft: Partial<Draft>): Item[] {
  return items.map((item) => {
    if (item.id !== id) return item;
    const next: Item = { ...item, needsReview: false, reviewReasons: [] };
    if (draft.type !== undefined) next.type = draft.type;
    if (draft.text !== undefined) next.text = draft.text.trim();
    if ("detail" in draft) next.detail = clean(draft.detail);
    if ("date" in draft || "time" in draft) next.due = makeDue(draft.date, draft.time);
    return next;
  });
}

/** 확인 필요의 [맞아요] */
export function acknowledgeItem(items: Item[], id: string): Item[] {
  return items.map((item) => (item.id === id ? { ...item, needsReview: false, reviewReasons: [] } : item));
}

export function addItem(items: Item[], id: string, draft: Draft): Item[] {
  const item: Item = {
    id,
    type: draft.type,
    text: draft.text.trim(),
    detail: clean(draft.detail),
    due: makeDue(draft.date, draft.time),
    evidence: null,
    needsReview: false,
    reviewReasons: [],
    origin: "user",
    done: false,
    memo: { links: [], facts: [] },
  };
  if (!item.detail) delete item.detail;
  if (!item.due) delete item.due;
  return [...items, item];
}

export function removeItem(items: Item[], id: string): { items: Item[]; item: Item; index: number } | null {
  const index = items.findIndex((i) => i.id === id);
  if (index < 0) return null;
  return { items: items.filter((_, i) => i !== index), item: items[index], index };
}

export function restoreItem(items: Item[], item: Item, index: number): Item[] {
  if (items.some((i) => i.id === item.id)) return items;
  return items.toSpliced(Math.min(index, items.length), 0, item);
}

/** 마감 → 할 일 → 놓치면 → 금지. 빈 그룹은 없다 */
export function groupByType(items: Item[]): { type: ItemType; items: Item[] }[] {
  return TYPE_ORDER.map((type) => ({ type, items: items.filter((i) => i.type === type) })).filter(
    (g) => g.items.length > 0,
  );
}
