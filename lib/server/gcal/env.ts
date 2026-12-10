// 구글 캘린더 연결에 필요한 서버 설정. 하나라도 없으면 연결 기능을 끈다
import { isCryptoConfigured } from "@/lib/server/crypto";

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
