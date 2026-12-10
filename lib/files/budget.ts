// 스캔 PDF 쪽 이미지를 합계 용량 안으로 맞춘다 (D48). 크기·품질을 단계별로 낮춰 가며 다시 만든다.

export interface Attempt {
  /** 쪽의 긴 변(px) */
  side: number;
  /** JPEG 품질 0~1 */
  quality: number;
}

export const ATTEMPTS: readonly Attempt[] = [
  { side: 1600, quality: 0.8 },
  { side: 1400, quality: 0.7 },
  { side: 1200, quality: 0.6 },
  { side: 1000, quality: 0.5 },
];

/** 합계가 budget 이하인 첫 결과를 돌려준다. 가장 작은 시도도 넘으면 null */
export async function encodeWithinBudget(
  encode: (attempt: Attempt) => Promise<Blob[]>,
  budget: number,
): Promise<Blob[] | null> {
  for (const attempt of ATTEMPTS) {
    const pages = await encode(attempt);
    if (pages.reduce((sum, page) => sum + page.size, 0) <= budget) return pages;
  }
  return null;
}
