// FR-08 항목 유형 보정
import type { Due, ItemType } from "./types";

export interface Classified {
  type: ItemType;
  due: Due | undefined;
  corrected: boolean; // 사용자에게 확인받을 보정인지
}

export function classify(type: ItemType, due: Due | undefined): Classified {
  if (type === "risk" || type === "dont") return { type, due: undefined, corrected: false };
  const fixed: ItemType = due ? "deadline" : "todo";
  // todo → deadline은 조용히 고친다(D10). 날짜는 FR-09에서 따로 검증한다
  return { type: fixed, due, corrected: type === "deadline" && fixed === "todo" };
}
