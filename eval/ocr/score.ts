// FR-06 글자 읽기(OCR) 채점. 규칙은 docs/EVAL.md "글자 읽기 평가"에 결과를 보기 전에 고정했다. 순수 함수만 둔다.

/** 정규화: NFC → 이모지·장식 기호(📅 📍 🎟 📝 ◀) 제거 → 모든 공백·줄바꿈 제거 */
export function normalizeOcr(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\p{Extended_Pictographic}◀️‍]/gu, "")
    .replace(/\s+/gu, "");
}

/** 문자(코드 포인트) 단위 Levenshtein 편집 거리 */
export function editDistance(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    for (let j = 1; j <= y.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[y.length];
}

export interface FileScore {
  id: string;
  chars: number; // 정규화한 정답 글자 수
  distance: number;
  accuracy: number; // 1 - distance / chars (음수는 0으로 자르지 않고 그대로)
  keys: { key: string; ok: boolean }[];
}

export function scoreOcr(id: string, truth: string, ocr: string, keys: string[]): FileScore {
  const t = normalizeOcr(truth);
  const o = normalizeOcr(ocr);
  const chars = Array.from(t).length;
  const distance = editDistance(t, o);
  return { id, chars, distance, accuracy: 1 - distance / chars, keys: keys.map((key) => ({ key, ok: o.includes(normalizeOcr(key)) })) };
}

export function summarizeOcr(scores: FileScore[]) {
  const chars = scores.reduce((s, f) => s + f.chars, 0);
  const distance = scores.reduce((s, f) => s + f.distance, 0);
  const keys = scores.flatMap((f) => f.keys);
  return { chars, distance, accuracy: 1 - distance / chars, keysOk: keys.filter((k) => k.ok).length, keysTotal: keys.length };
}

/** 틀린 곳을 보여 주려고 정규화한 두 글을 앞뒤 공통부분을 떼고 비교한다(예시 수집용) */
export function diffSpan(truth: string, ocr: string): { truth: string; ocr: string } | null {
  const t = Array.from(normalizeOcr(truth));
  const o = Array.from(normalizeOcr(ocr));
  let s = 0;
  while (s < t.length && s < o.length && t[s] === o[s]) s++;
  let e = 0;
  while (e < t.length - s && e < o.length - s && t[t.length - 1 - e] === o[o.length - 1 - e]) e++;
  const cut = (arr: string[]) => arr.slice(Math.max(0, s - 6), arr.length - e + 6).join("");
  return t.length === o.length && s === t.length ? null : { truth: cut(t), ocr: cut(o) };
}
