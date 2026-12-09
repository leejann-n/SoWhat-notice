// PRD 12장 ④ 검증 → ⑤ 정리. AI 응답은 Zod 검사를 마친 값을 받는다.
import type { AiItem, AiResult } from "../ai/schema";
import { classify } from "./classify";
import { hasTimeExpression, isTime, parseTime, validateDue } from "./dates";
import { dedupe } from "./dedupe";
import { findEvidence } from "./evidence";
import { verifyFacts, verifyLinks } from "./links";
import { getReviewReasons, truncate } from "./review";
import type { Due, Item, ItemType } from "./types";

const MAX_ITEMS = 20;
const MAX_TEXT = 60;
const MAX_DETAIL = 100;
const TYPE_ORDER: Record<ItemType, number> = { deadline: 0, todo: 1, risk: 2, dont: 3 };

interface ResolvedDue {
  due?: Due;
  invalid: boolean;
  ambiguous?: boolean;
}

function resolveDue(ai: AiItem, noticeDate: string): ResolvedDue {
  const raw = ai.due_raw ?? "";
  if (!raw && !ai.due_date && !ai.due_time) return { invalid: false };

  const { date, valid, ambiguous } = validateDue(raw, ai.due_date ?? undefined, noticeDate);
  if (!date) return { invalid: true };

  // 원문 표현에 시각이 없는데 AI가 붙인 시각(예: 날짜만 있는 마감의 23:59)은 믿지 않고 지운다 (D30).
  // 틀린 형식(25:00 등)은 그대로 두어 확인 필요로 알린다
  const given = ai.due_time ?? undefined;
  const aiTime = given && isTime(given) && !hasTimeExpression(raw) ? undefined : given;
  const time = parseTime(raw) ?? (aiTime && isTime(aiTime) ? aiTime : undefined);
  const badTime = !time && Boolean(aiTime);
  const invalid = !valid || badTime;
  return { due: { date, ...(time && { time }), raw }, invalid, ambiguous: ambiguous && !invalid };
}

function toItem(ai: AiItem, rawText: string, noticeDate: string, id: string): Item {
  const { due, invalid, ambiguous } = resolveDue(ai, noticeDate);
  const classified = classify(ai.type, due);
  const evidence = findEvidence(rawText, ai.quote);
  const text = truncate(ai.text, MAX_TEXT);
  const detail = ai.detail ? truncate(ai.detail, MAX_DETAIL) : undefined;
  const dropsDate = ai.type === "risk" || ai.type === "dont";
  const reviewReasons = getReviewReasons({
    lowConfidence: ai.confidence === "low",
    noEvidence: evidence === null,
    invalidDate: invalid && !dropsDate,
    ambiguousDate: Boolean(ambiguous) && !dropsDate,
    truncated: text.truncated || Boolean(detail?.truncated),
    typeCorrected: classified.corrected,
  });

  return {
    id,
    type: classified.type,
    text: text.value,
    ...(detail && { detail: detail.value }),
    ...(classified.due && { due: classified.due }),
    evidence,
    needsReview: reviewReasons.length > 0,
    reviewReasons,
    origin: "ai",
    done: false,
    memo: {
      links: verifyLinks(ai.memo.links, rawText),
      facts: verifyFacts(ai.memo.facts, rawText, noticeDate),
    },
  };
}

/** 유형 순, 같은 유형 안에서는 원문 등장 순서 (FR-08). 근거 없는 항목은 뒤로 */
function byDisplayOrder(a: Item, b: Item): number {
  const position = (item: Item) => item.evidence?.start ?? Number.MAX_SAFE_INTEGER;
  return TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || position(a) - position(b);
}

export function postProcess(
  aiResult: AiResult,
  rawText: string,
  noticeDate: string,
  createId: (index: number) => string = (index) => `item-${index + 1}`,
): Item[] {
  if (!aiResult.is_notice) return [];
  const items = aiResult.items.map((ai, i) => toItem(ai, rawText, noticeDate, createId(i)));
  return dedupe(items).sort(byDisplayOrder).slice(0, MAX_ITEMS);
}
