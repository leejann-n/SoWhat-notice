// FR-15 원문 하이라이트 구간 계산 (순수 함수)
import type { Item } from "./types";

export interface Segment {
  start: number;
  end: number;
  /** 이 구간을 근거로 쓰는 항목들. 목록 순서 */
  ids: string[];
  /** 칠할 색을 정하는 항목: 겹치면 먼저 시작하는 항목. 칠하지 않는 구간은 null */
  colorId: string | null;
}

type Source = Pick<Item, "id" | "evidence">;

/** 원문을 근거 경계에서 잘라 구간 목록을 만든다. 이어 붙이면 항상 원문과 같다 */
export function buildSegments(rawText: string, items: Source[]): Segment[] {
  const length = rawText.length;
  if (length === 0) return [];

  const ranges = items.flatMap((item, order) => {
    if (!item.evidence) return [];
    const start = Math.max(0, item.evidence.start);
    const end = Math.min(length, item.evidence.end);
    return start < end ? [{ id: item.id, start, end, order }] : [];
  });

  const cuts = [...new Set([0, length, ...ranges.flatMap((r) => [r.start, r.end])])].sort((a, b) => a - b);

  const segments: Segment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [start, end] = [cuts[i], cuts[i + 1]];
    const covering = ranges.filter((r) => r.start <= start && r.end >= end);
    const first = covering.reduce<(typeof covering)[number] | null>(
      (best, r) =>
        !best || r.start < best.start || (r.start === best.start && r.order < best.order) ? r : best,
      null,
    );
    segments.push({ start, end, ids: covering.map((r) => r.id), colorId: first?.id ?? null });
  }
  return segments;
}
