// FR-10 근거 검증
import type { Evidence } from "./types";

const IGNORED = /[\s\p{P}]/u; // 따옴표 모양 차이도 문장부호라 함께 무시된다
const DIGIT = /\d/;

/** 공백·문장부호를 뺀 글자와, 각 글자의 원문 위치 */
function compact(text: string) {
  let value = "";
  const positions: number[] = [];
  for (let i = 0; i < text.length; ) {
    const char = String.fromCodePoint(text.codePointAt(i)!);
    // 숫자 사이의 부호는 뜻을 바꾸므로 남긴다 (1.5 ≠ 15, 12:30 ≠ 1230)
    const betweenDigits =
      !/\s/.test(char) && DIGIT.test(text[i - 1] ?? "") && DIGIT.test(text[i + 1] ?? "");
    if (!IGNORED.test(char) || betweenDigits) {
      for (let k = 0; k < char.length; k++) {
        value += char[k];
        positions.push(i + k);
      }
    }
    i += char.length;
  }
  return { value, positions };
}

function toEvidence(rawText: string, start: number, end: number): Evidence {
  return { quote: rawText.slice(start, end), start, end };
}

export function findEvidence(rawText: string, quote: string): Evidence | null {
  const needle = compact(quote).value;
  if (!needle) return null;

  const exact = rawText.indexOf(quote);
  if (exact >= 0) return toEvidence(rawText, exact, exact + quote.length);

  const haystack = compact(rawText);
  const found = haystack.value.indexOf(needle);
  if (found < 0) return null;
  return toEvidence(
    rawText,
    haystack.positions[found],
    haystack.positions[found + needle.length - 1] + 1,
  );
}
