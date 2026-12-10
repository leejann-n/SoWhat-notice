// 구글 캘린더 연결에 필요한 서버 설정. 하나라도 없으면 연결 기능을 끈다
import { isCryptoConfigured } from "@/lib/server/crypto";

export const CONFIG_NAMES = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "TOKEN_ENCRYPTION_KEY"] as const;

/** 비어 있거나 형식이 틀린 설정의 이름만 돌려준다(값은 절대 싣지 않는다). 모두 있으면 빈 배열 */
export function missingGoogleConfig(): string[] {
  const missing: string[] = [];
  if (!process.env.GOOGLE_CLIENT_ID?.trim()) missing.push("GOOGLE_CLIENT_ID");
  if (!process.env.GOOGLE_CLIENT_SECRET?.trim()) missing.push("GOOGLE_CLIENT_SECRET");
  if (!process.env.TOKEN_ENCRYPTION_KEY?.trim()) missing.push("TOKEN_ENCRYPTION_KEY");
  else if (!isCryptoConfigured()) missing.push("TOKEN_ENCRYPTION_KEY(형식 오류)");
  return missing;
}

export function googleCreds(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret && isCryptoConfigured() ? { clientId, clientSecret } : null;
}

/** 다른 사이트에서 몰래 보내는 요청을 막는다. Origin이 있으면 우리 host와 같아야 한다 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin) return true;
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}
