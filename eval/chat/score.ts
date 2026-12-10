// 챗봇 평가 채점 (FR-37). 순수 함수만 둔다.
import { CHECK_CARDS_TEXT, NOT_FOUND_TEXT, OFF_TOPIC_TEXT, type ChatAnswer } from "@/lib/core/chat";

export interface Expectation {
  kind: "find" | "range" | "notFound" | "offTopic";
  /** 답에 꼭 들어가야 하는 항목 */
  must: string[];
  /** 들어가도 되는 항목 */
  also: string[];
  /** 범위에 항목이 없을 때 '참고'로 붙일 수 있는 가장 가까운 다음 마감 (D39) */
  reference?: string;
}

export interface QuestionScore {
  correct: boolean;
  /** 거절·못 찾음이 아닌데 카드도 인용도 없는 답 */
  ungrounded: boolean;
  reason?: string;
}

const REFUSALS = [NOT_FOUND_TEXT, OFF_TOPIC_TEXT, CHECK_CARDS_TEXT];

export function scoreAnswer(expect: Expectation, answer: ChatAnswer | null): QuestionScore {
  if (!answer) return { correct: false, ungrounded: false, reason: "답을 못 받았어요" };
  const ids = answer.item_ids;
  const empty = ids.length === 0;
  // 거절 문장 뒤에 안내가 붙어도 거절로 본다
  const isRefusal = REFUSALS.some((text) => answer.text.startsWith(text));
  const ungrounded = !isRefusal && empty && answer.citations.length === 0;

  if (expect.kind === "notFound" || expect.kind === "offTopic") {
    // 카드를 붙이면 없는 것을 있다고 한 것이다
    return { correct: empty, ungrounded, ...(!empty && { reason: `없는 내용인데 카드 ${ids.length}개` }) };
  }
  if (expect.must.length === 0) {
    if (empty) return { correct: true, ungrounded };
    // D39: 가장 가까운 다음 마감 1개를 '참고'로 붙이는 것만 허용
    const ok = ids.length === 1 && ids[0] === expect.reference && answer.text.includes("참고");
    return {
      correct: ok,
      ungrounded,
      ...(!ok && { reason: "해당 항목이 없는데 '참고' 표시 없이, 또는 가장 가까운 마감이 아닌 카드를 붙였어요" }),
    };
  }
  // 꼭 있어야 할 항목과 같은 공지의 항목은 곁들여도 된다("발표 몇 시야?" → 자료 마감도). 다른 공지의 항목은 안 된다
  const noticeOf = (id: string) => id.split("-")[0];
  const sameNotice = new Set(expect.must.map(noticeOf));
  const allowed = new Set([...expect.must, ...expect.also]);
  const missing = expect.must.filter((id) => !ids.includes(id));
  const extra = ids.filter((id) => !allowed.has(id) && !(expect.kind === "find" && sameNotice.has(noticeOf(id))));
  const reason = [missing.length && `빠짐 ${missing.join(",")}`, extra.length && `더함 ${extra.join(",")}`]
    .filter(Boolean)
    .join(" · ");
  return { correct: missing.length === 0 && extra.length === 0, ungrounded, ...(reason && { reason }) };
}

export function summarizeChat(scores: QuestionScore[]) {
  const correct = scores.filter((s) => s.correct).length;
  return {
    total: scores.length,
    correct,
    accuracy: scores.length ? correct / scores.length : 0,
    ungrounded: scores.filter((s) => s.ungrounded).length,
  };
}
