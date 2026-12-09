// FR-34 채점 (순수 함수). 지표 정의는 docs/EVAL.md
import { similarity } from "@/lib/core/dedupe";
import { findEvidence } from "@/lib/core/evidence";
import type { Item, ItemType } from "@/lib/core/types";
import type { Answer, GoldItem } from "./answers";

const MIN_OVERLAP = 0.5;
const MIN_SIMILARITY = 0.6;

export const TARGETS = {
  recall: 0.85,
  precision: 0.8,
  dateAccuracy: 0.9,
  typeAccuracy: 0.8,
} as const;

export type Outcome =
  | { ok: true; rawText: string; isNotice: boolean; items: Item[] }
  | { ok: false; code: string };

export interface NoticeScore {
  goldRequired: number;
  hit: number; // 재현율 분자
  predCounted: number; // 정밀도 분모 (optional과 맞은 예측은 뺀다)
  tp: number; // 정밀도 분자
  dateTotal: number;
  dateCorrect: number;
  typeTotal: number;
  typeCorrect: number;
  evidenceTotal: number;
  evidencePassed: number;
  isNoticeCorrect: boolean;
  expectReviewTotal: number;
  expectReviewHit: number;
  error?: string;
  missed: GoldItem[];
  extra: { type: ItemType; text: string; quote?: string }[];
  dateErrors: { text: string; expected: string; actual: string }[];
  typeErrors: { text: string; expected: ItemType; actual: ItemType }[];
  reviewMisses: string[];
}

/** 원문에서 정답 근거가 차지하는 범위. 못 찾으면 null */
function goldRange(gold: GoldItem, rawText: string) {
  const first = findEvidence(rawText, gold.quote);
  const last = gold.quoteEnd ? findEvidence(rawText, gold.quoteEnd) : first;
  const found = [first, last].filter((span) => span !== null);
  if (!found.length) return null;
  return {
    start: Math.min(...found.map((s) => s.start)),
    end: Math.max(...found.map((s) => s.end)),
  };
}

/** 묶음 정답의 범위 안에 결과의 근거가 통째로 들어가는지 */
function inGroup(gold: GoldItem, predicted: Item, rawText: string): boolean {
  const range = gold.group ? goldRange(gold, rawText) : null;
  const evidence = predicted.evidence;
  return Boolean(range && evidence && evidence.start >= range.start && evidence.end <= range.end);
}

/** 근거(정답 근거 중 덮인 비율)와 문장이 얼마나 가까운지. 기준 미달이면 0 */
function closeness(gold: GoldItem, predicted: Item, rawText: string): number {
  const goldSpan = goldRange(gold, rawText);
  let overlap = 0;
  if (goldSpan && predicted.evidence) {
    const shared =
      Math.min(goldSpan.end, predicted.evidence.end) -
      Math.max(goldSpan.start, predicted.evidence.start);
    overlap = Math.max(0, shared) / (goldSpan.end - goldSpan.start);
  }
  if (inGroup(gold, predicted, rawText)) overlap = 1;
  const alike = similarity(gold.text, predicted.text);
  if (overlap < MIN_OVERLAP && alike < MIN_SIMILARITY) return 0;
  return overlap + alike;
}

const sameType = (gold: GoldItem, predicted: Item) =>
  gold.type === predicted.type || Boolean(gold.altTypes?.includes(predicted.type));

/**
 * golds를 predicted에 하나씩 짝짓는다. 짝의 수가 가장 많게 한다(증가 경로).
 * pairs(예측 번호 → 정답 번호)에 이미 있는 짝은 상대가 바뀔 수는 있어도 없어지지 않는다.
 */
function assign(
  golds: number[],
  candidates: (gold: number) => number[],
  pairs: Map<number, number>,
) {
  const take = (gold: number, seen: Set<number>): boolean =>
    candidates(gold).some((p) => {
      if (seen.has(p)) return false;
      seen.add(p);
      const holder = pairs.get(p);
      if (holder !== undefined && !take(holder, seen)) return false;
      pairs.set(p, gold);
      return true;
    });
  for (const gold of golds) take(gold, new Set());
}

const dueText = (date?: string, time?: string) =>
  date ? [date, time].filter(Boolean).join(" ") : "없음";

export function scoreNotice(answer: Answer, outcome: Outcome): NoticeScore {
  const golds = answer.items;
  const items = outcome.ok ? outcome.items : [];
  const rawText = outcome.ok ? outcome.rawText : "";
  const indexes = golds.map((_, i) => i);
  const required = indexes.filter((i) => !golds[i].optional);
  const optional = indexes.filter((i) => golds[i].optional);

  const near = golds.map((gold) => items.map((p) => closeness(gold, p, rawText)));
  const candidates = (accepts: (gold: number, p: number) => boolean) => (gold: number) =>
    items
      .map((_, p) => p)
      .filter((p) => near[gold][p] > 0 && accepts(gold, p))
      .sort((a, b) => near[gold][b] - near[gold][a]);

  const pairs = new Map<number, number>();
  const strict = candidates((g, p) => sameType(golds[g], items[p]));
  assign(required, strict, pairs);
  assign(optional, strict, pairs);
  const matched = new Map([...pairs].map(([p, g]) => [g, p]));

  // 묶음 정답에서 나뉘어 나온 나머지는 같은 맞힘에 합친다
  const absorbed = new Set<number>();
  for (const g of matched.keys()) {
    items.forEach((predicted, p) => {
      if (pairs.has(p) || absorbed.has(p)) return;
      if (sameType(golds[g], predicted) && inGroup(golds[g], predicted, rawText)) absorbed.add(p);
    });
  }

  // 유형 정확도용: 남은 것끼리 유형을 빼고 한 번 더 짝짓는다
  const loose = new Map<number, number>();
  assign(
    [...required, ...optional].filter((g) => !matched.has(g)),
    candidates((_, p) => !pairs.has(p) && !absorbed.has(p)),
    loose,
  );
  const crossed = [...loose]
    .filter(([, g]) => !golds[g].optional)
    .sort(([, a], [, b]) => a - b);

  const score: NoticeScore = {
    goldRequired: required.length,
    hit: 0,
    predCounted: items.length - absorbed.size,
    tp: 0,
    dateTotal: 0,
    dateCorrect: 0,
    typeTotal: 0,
    typeCorrect: 0,
    evidenceTotal: items.length,
    evidencePassed: items.filter((p) => p.evidence !== null).length,
    isNoticeCorrect: outcome.ok && outcome.isNotice === answer.isNotice,
    expectReviewTotal: required.filter((g) => golds[g].expectReview).length,
    expectReviewHit: 0,
    ...(!outcome.ok && { error: outcome.code }),
    missed: [],
    extra: [],
    dateErrors: [],
    typeErrors: [],
    reviewMisses: [],
  };

  const gradeDate = (gold: GoldItem, predicted: Item) => {
    if (!gold.due_date || !(gold.type === "deadline" || predicted.due)) return;
    score.dateTotal += 1;
    const expected = dueText(gold.due_date, gold.due_time);
    const actual = dueText(predicted.due?.date, predicted.due?.time);
    if (expected === actual) score.dateCorrect += 1;
    else score.dateErrors.push({ text: gold.text, expected, actual });
  };

  for (const g of indexes) {
    const gold = golds[g];
    const p = matched.get(g);
    if (gold.optional) {
      // 짝지어진 결과의 날짜는 optional이어도 채점한다 (재현율·정밀도·유형에는 넣지 않는다)
      if (p !== undefined) gradeDate(gold, items[p]);
      // 같은 예측이 loose로만 맞아도(유형이 달라도) 감점하지 않는다
      if (p !== undefined || [...loose.values()].includes(g)) score.predCounted -= 1;
      continue;
    }
    if (p === undefined) {
      score.missed.push(gold);
      continue;
    }

    const predicted = items[p];
    score.typeTotal += 1;
    score.typeCorrect += 1;

    gradeDate(gold, predicted);

    if (gold.expectReview && !predicted.needsReview) {
      score.reviewMisses.push(gold.text);
      continue;
    }
    if (gold.expectReview) score.expectReviewHit += 1;
    score.hit += 1;
    score.tp += 1;
  }

  for (const [p, g] of crossed) {
    score.typeTotal += 1;
    score.typeErrors.push({ text: golds[g].text, expected: golds[g].type, actual: items[p].type });
  }

  const optionalLoose = new Set([...loose].filter(([, g]) => golds[g].optional).map(([p]) => p));
  items.forEach((predicted, p) => {
    if (pairs.has(p) || absorbed.has(p) || optionalLoose.has(p)) return;
    const quote = predicted.evidence?.quote;
    score.extra.push({ type: predicted.type, text: predicted.text, ...(quote && { quote }) });
  });

  return score;
}

export interface Summary {
  recall: number | null;
  precision: number | null;
  dateAccuracy: number | null;
  typeAccuracy: number | null;
  evidencePassRate: number | null;
  isNoticeAccuracy: number | null;
  expectReview: { hit: number; total: number };
  counts: Record<"recall" | "precision" | "dateAccuracy" | "typeAccuracy", [number, number]>;
  passed: Record<keyof typeof TARGETS, boolean>;
  errors: number;
  avgMs: number;
  maxMs: number;
}

const ratio = (part: number, whole: number) => (whole ? part / whole : null);

/** 공지별 비율의 평균이 아니라 항목을 모두 합쳐서 낸다 */
export function summarize(results: { ms: number; score: NoticeScore }[]): Summary {
  const sum = (pick: (s: NoticeScore) => number) =>
    results.reduce((total, r) => total + pick(r.score), 0);
  const counts: Summary["counts"] = {
    recall: [sum((s) => s.hit), sum((s) => s.goldRequired)],
    precision: [sum((s) => s.tp), sum((s) => s.predCounted)],
    dateAccuracy: [sum((s) => s.dateCorrect), sum((s) => s.dateTotal)],
    typeAccuracy: [sum((s) => s.typeCorrect), sum((s) => s.typeTotal)],
  };
  const values = {
    recall: ratio(...counts.recall),
    precision: ratio(...counts.precision),
    dateAccuracy: ratio(...counts.dateAccuracy),
    typeAccuracy: ratio(...counts.typeAccuracy),
  };
  const passed = Object.fromEntries(
    Object.entries(TARGETS).map(([key, target]) => [
      key,
      (values[key as keyof typeof TARGETS] ?? -1) >= target,
    ]),
  ) as Summary["passed"];
  const times = results.map((r) => r.ms);

  return {
    ...values,
    evidencePassRate: ratio(
      sum((s) => s.evidencePassed),
      sum((s) => s.evidenceTotal),
    ),
    isNoticeAccuracy: ratio(
      sum((s) => Number(s.isNoticeCorrect)),
      results.length,
    ),
    expectReview: { hit: sum((s) => s.expectReviewHit), total: sum((s) => s.expectReviewTotal) },
    counts,
    passed,
    errors: results.filter((r) => r.score.error).length,
    avgMs: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0,
    maxMs: times.length ? Math.max(...times) : 0,
  };
}
