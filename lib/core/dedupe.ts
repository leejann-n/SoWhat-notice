// FR-07 중복 합치기
import type { Item } from "./types";

const SIMILAR = 0.85;
const SIMILAR_WITH_SAME_EVIDENCE = 0.5; // 한 문장에 할 일이 둘일 수 있다(D9)

const letters = (text: string) => [...text.replace(/[\s\p{P}]/gu, "")];

/** 편집 거리 기반 유사도 0~1 */
export function similarity(a: string, b: string): number {
  const x = letters(a);
  const y = letters(b);
  const longest = Math.max(x.length, y.length);
  if (longest === 0) return 1;
  let previous = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const current = [i];
    for (let j = 1; j <= y.length; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return 1 - previous[y.length] / longest;
}

function isDuplicate(a: Item, b: Item): boolean {
  if (a.type !== b.type) return false;
  const sameEvidence =
    a.evidence !== null &&
    b.evidence !== null &&
    a.evidence.start === b.evidence.start &&
    a.evidence.end === b.evidence.end;
  return similarity(a.text, b.text) >= (sameEvidence ? SIMILAR_WITH_SAME_EVIDENCE : SIMILAR);
}

function unique<T>(values: T[], key: (value: T) => string, max: number): T[] {
  return [...new Map(values.map((v) => [key(v), v])).values()].slice(0, max);
}

/** 먼저 나온 항목을 남기고, 비어 있는 값만 채운다 */
function merge(a: Item, b: Item): Item {
  const evidence = a.evidence ?? b.evidence;
  const reviewReasons = [...new Set([...a.reviewReasons, ...b.reviewReasons])].filter(
    (reason) => !(evidence && reason === "evidence_not_found"),
  );
  return {
    ...a,
    detail: a.detail ?? b.detail,
    due: a.due ?? b.due,
    evidence,
    needsReview: reviewReasons.length > 0,
    reviewReasons,
    memo: {
      ...a.memo,
      links: unique([...a.memo.links, ...b.memo.links], (l) => l.url, 3),
      facts: unique([...a.memo.facts, ...b.memo.facts], (f) => `${f.label}\n${f.value}`, 6),
    },
  };
}

export function dedupe(items: Item[]): Item[] {
  const result: Item[] = [];
  for (const item of items) {
    const index = result.findIndex((kept) => isDuplicate(kept, item));
    if (index < 0) result.push(item);
    else result[index] = merge(result[index], item);
  }
  return result;
}
