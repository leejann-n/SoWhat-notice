// PRD 12장 ① 입력 정리. 이 결과가 rawText이며 근거 위치의 기준이다.
export function normalizeText(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ $/gm, "")
    .replace(/\n{4,}/g, "\n\n\n"); // 빈 줄 3개 이상 → 2개
}
