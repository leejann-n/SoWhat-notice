// FR-08 항목 유형 보정
import type { Due, ItemType } from "./types";

export interface Classified {
  type: ItemType;
  due: Due | undefined;
  corrected: boolean; // 유형이 바뀌었는지 (확인 필요 조건)
}

export function classify(type: ItemType, due: Due | undefined): Classified {
  if (type === "risk" || type === "dont") return { type, due: undefined, corrected: false };
  const fixed: ItemType = due ? "deadline" : "todo";
  return { type: fixed, due, corrected: fixed !== type };
}
