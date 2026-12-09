// FR-18 통합 할 일 목록 정렬
import { dueKey, nowKey } from "./dates";
import type { Item } from "./types";

export interface SortEntry {
  item: Item;
  noticeCreatedAt: string; // ISO 8601
}

/** 0 지난 마감 · 1 임박 · 2 마감 없는 할 일 · 3 놓치면·금지 · 4 완료 */
function group(item: Item, now: string): number {
  if (item.type === "risk" || item.type === "dont") return 3;
  if (item.done) return 4;
  if (!item.due) return 2;
  return dueKey(item.due) < now ? 0 : 1;
}

function compareWithin(rank: number, a: SortEntry, b: SortEntry): number {
  if (rank <= 1) return dueKey(a.item.due!).localeCompare(dueKey(b.item.due!));
  if (rank === 2) return Date.parse(b.noticeCreatedAt) - Date.parse(a.noticeCreatedAt);
  if (rank === 3) return Number(a.item.type === "dont") - Number(b.item.type === "dont");
  return 0;
}

export function sortItems<T extends SortEntry>(entries: T[], now: Date): T[] {
  const key = nowKey(now);
  return [...entries].sort((a, b) => {
    const rank = group(a.item, key);
    return rank - group(b.item, key) || compareWithin(rank, a, b);
  });
}
