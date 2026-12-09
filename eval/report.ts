// 채점 결과를 표와 오류 목록 글로 바꾼다
import { TARGETS, type NoticeScore, type Summary } from "./score";

export const SLOW_MS = 35_000;

export interface NoticeReport {
  id: string;
  file: string;
  ms: number;
  score: NoticeScore;
}

const percent = (value: number | null) => (value === null ? "-" : `${(value * 100).toFixed(1)}%`);
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;
const cell = (part: number, whole: number) => (whole ? `${part}/${whole}` : "-");

export function formatTable(notices: NoticeReport[]): string {
  const rows = notices.map(({ id, ms, score: s }) =>
    [
      id,
      cell(s.hit, s.goldRequired),
      cell(s.tp, s.predCounted),
      cell(s.dateCorrect, s.dateTotal),
      cell(s.typeCorrect, s.typeTotal),
      cell(s.evidencePassed, s.evidenceTotal),
      s.isNoticeCorrect ? "O" : "X",
      cell(s.expectReviewHit, s.expectReviewTotal),
      seconds(ms) + (ms >= SLOW_MS ? " ⚠" : ""),
      s.error ?? "",
    ].join(" | "),
  );
  return [
    "번호 | 재현 | 정밀 | 날짜 | 유형 | 근거 | 판별 | 확인필요 | 시간 | 오류",
    ...rows,
  ].join("\n");
}

export function formatSummary(summary: Summary, notices: NoticeReport[]): string {
  const goal = (key: keyof typeof TARGETS, label: string) => {
    const [part, whole] = summary.counts[key];
    const verdict = summary.passed[key] ? "통과" : "미달";
    return `${label}: ${percent(summary[key])} (${part}/${whole}) · 목표 ${TARGETS[key] * 100}% · ${verdict}`;
  };
  const slow = notices.filter((n) => n.ms >= SLOW_MS);
  return [
    goal("recall", "재현율"),
    goal("precision", "정밀도"),
    goal("dateAccuracy", "날짜 정확도"),
    goal("typeAccuracy", "유형 정확도"),
    `근거 검증 통과율: ${percent(summary.evidencePassRate)}`,
    `공지 판별 정확도: ${percent(summary.isNoticeAccuracy)}`,
    `확인 필요(expectReview) 적중: ${summary.expectReview.hit}/${summary.expectReview.total}`,
    `분석 오류: ${summary.errors}건`,
    `응답 시간: 평균 ${seconds(summary.avgMs)} · 최대 ${seconds(summary.maxMs)}`,
    `45초 제한에 가까운 공지(35초 이상): ${
      slow.map((n) => `${n.id}(${seconds(n.ms)})`).join(", ") || "없음"
    }`,
  ].join("\n");
}

export function formatErrors(title: string, notices: NoticeReport[]): string {
  const sections = notices.flatMap(({ id, file, ms, score: s }) => {
    const lines = [
      ...(s.error ? [`- 오류: ${s.error}`] : []),
      ...(!s.error && !s.isNoticeCorrect ? ["- 공지 판별(isNotice)이 틀림"] : []),
      ...s.missed.map((g) => `- 놓친 항목: [${g.type}] ${g.text} — 근거 "${g.quote}"`),
      ...s.reviewMisses.map((text) => `- 확인 필요가 안 뜸: ${text}`),
      ...s.extra.map(
        (e) => `- 틀린 항목(정답에 없음): [${e.type}] ${e.text} — 근거 ${e.quote ? `"${e.quote}"` : "없음"}`,
      ),
      ...s.typeErrors.map((e) => `- 틀린 유형: ${e.text} — 정답 ${e.expected}, 결과 ${e.actual}`),
      ...s.dateErrors.map((e) => `- 틀린 날짜: ${e.text} — 정답 ${e.expected}, 결과 ${e.actual}`),
      ...(ms >= SLOW_MS ? [`- 느림: ${seconds(ms)}`] : []),
    ];
    return lines.length ? [`## ${id} (${file})\n\n${lines.join("\n")}`] : [];
  });
  return `# ${title}\n\n${sections.join("\n\n") || "놓친 항목·틀린 항목·오류가 없어요."}\n`;
}
