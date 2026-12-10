// 서버 전용: 구글 refresh token 암호화(AES-256-GCM)와 OAuth state 서명(HMAC-SHA256). 키는 TOKEN_ENCRYPTION_KEY.
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const VERSION = "v1";

function key(label: string): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY?.trim();
  const bytes = raw ? Buffer.from(raw, "base64") : Buffer.alloc(0);
  if (bytes.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY가 없거나 32바이트(base64)가 아니에요");
  // 용도별로 다른 키를 쓴다(암호화와 서명이 같은 키를 쓰지 않게)
  return createHmac("sha256", bytes).update(label).digest();
}

export function isCryptoConfigured(): boolean {
  try {
    key("check");
    return true;
  } catch {
    return false;
  }
}

/** "v1.iv.tag.암호문" (모두 base64url). 같은 글이라도 매번 다르다 */
export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("encrypt"), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function decryptToken(stored: string): string {
  const [version, iv, tag, body] = stored.split(".");
  if (version !== VERSION || !iv || !tag || !body) throw new Error("저장된 토큰 형식이 올바르지 않아요");
  const decipher = createDecipheriv("aes-256-gcm", key("encrypt"), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
}

const sign = (payload: string) => createHmac("sha256", key("state")).update(payload).digest("base64url");

export interface OAuthState {
  userId: string;
  nonce: string;
}

const STATE_TTL_MS = 10 * 60 * 1000;

/** 연결을 시작한 사용자와 브라우저를 묶는 서명된 state. nonce는 같은 브라우저 쿠키와도 맞춰 본다 */
export function makeState(userId: string, nonce: string, now: number): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, n: nonce, t: now })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readState(state: string | null, now: number): OAuthState | null {
  if (!state) return null;
  const [payload, signature] = state.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { u?: unknown; n?: unknown; t?: unknown };
    if (typeof data.u !== "string" || typeof data.n !== "string" || typeof data.t !== "number") return null;
    if (now - data.t > STATE_TTL_MS || data.t > now + 60_000) return null;
    return { userId: data.u, nonce: data.n };
  } catch {
    return null;
  }
}

export const newNonce = () => randomBytes(16).toString("base64url");
