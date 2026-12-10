// FR-31 구독 주소 토큰. 추측할 수 없는 32자 (calendar_links.ics_token과 같은 길이)
import { customAlphabet } from "nanoid";

export const TOKEN_LENGTH = 32;
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const generate = customAlphabet(ALPHABET, TOKEN_LENGTH);

export function makeIcsToken(): string {
  return generate();
}

/** `/cal/{token}.ics`의 경로 조각에서 토큰만 꺼낸다. 형식이 다르면 null */
export function parseFeedToken(segment: string): string | null {
  let value: string;
  try {
    value = decodeURIComponent(segment);
  } catch {
    return null;
  }
  const token = value.endsWith(".ics") ? value.slice(0, -4) : value;
  return /^[0-9A-Za-z]{32}$/.test(token) ? token : null;
}

export function feedPath(token: string): string {
  return `/cal/${token}.ics`;
}

/** 애플 캘린더에 추가용 webcal 주소. origin은 'https://host' 형태 */
export function webcalUrl(origin: string, token: string): string {
  return `webcal://${new URL(origin).host}${feedPath(token)}`;
}

export function httpsFeedUrl(origin: string, token: string): string {
  return `${origin}${feedPath(token)}`;
}
