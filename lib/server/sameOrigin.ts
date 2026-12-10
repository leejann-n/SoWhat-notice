// 다른 사이트에서 몰래 보내는 요청(CSRF)을 막는다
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
