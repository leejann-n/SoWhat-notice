import { expect, test, type APIRequestContext } from "@playwright/test";

// 로그인 세션 쿠키 (FR-25/30). 구글 캘린더 연결 직후 로그아웃되는 문제를 조사하며 만든 시험이다.
// 가짜 Supabase(e2e/fake-supabase.mjs)가 실제처럼 갱신 토큰을 회전시키고, 이미 쓴 토큰을 10초 뒤에 다시 쓰면(재사용 감지) 세션을 끊는다.
// 접근 토큰이 만료된 쿠키로 요청해서, 연결 시작·콜백 라우트가 세션 쿠키를 덮어쓰거나 지우거나 두 번 회전시키지 않는지 본다.
const FAKE = "http://localhost:54399";
const COOKIE = "sb-localhost-auth-token";

async function expiredSessionCookie(request: APIRequestContext) {
  const session = await (await request.get(`${FAKE}/__auth/session`)).json();
  return `${COOKIE}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
}
const authLog = async (request: APIRequestContext) =>
  (await (await request.get(`${FAKE}/__auth/log`)).json()) as { revoked: boolean; log: { token: string; result: string }[] };
const setCookies = (headers: { name: string; value: string }[]) => headers.filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value);

test("구글 연결 시작: 만료된 세션을 한 번만 갱신하고 새 세션 쿠키와 nonce 쿠키를 함께 내려 준다", async ({ request }) => {
  const cookie = await expiredSessionCookie(request);
  const res = await request.get("/api/calendar/connect", { headers: { cookie }, maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toContain("accounts.google.com");
  const cookies = setCookies(res.headersArray());
  expect(cookies.some((c) => c.startsWith(`${COOKIE}=`) && /max-age=\d{6,}/i.test(c))).toBe(true); // 새 세션, 오래 가는 쿠키
  expect(cookies.some((c) => c.startsWith("sw_gcal_nonce=") && !/max-age=0/i.test(c))).toBe(true);
  expect(cookies.some((c) => c.startsWith(`${COOKIE}=`) && /max-age=0/i.test(c))).toBe(false); // 세션을 지우지 않는다
  const { revoked, log } = await authLog(request);
  expect(revoked).toBe(false);
  expect(log.map((l) => l.result)).toEqual(["rotated"]);
});

test("구글 콜백(거절·실패 응답)도 세션 쿠키를 지우지 않고 nonce만 지운다", async ({ request }) => {
  const cookie = await expiredSessionCookie(request);
  for (const query of ["error=access_denied", "code=x&state=bad"]) {
    const res = await request.get(`/api/calendar/callback?${query}`, { headers: { cookie }, maxRedirects: 0 });
    expect(res.status()).toBe(307);
    const cookies = setCookies(res.headersArray());
    expect(cookies.some((c) => c.startsWith("sw_gcal_nonce=") && /max-age=0/i.test(c))).toBe(true);
    expect(cookies.some((c) => c.startsWith(`${COOKIE}=`) && /max-age=0/i.test(c))).toBe(false);
  }
  expect((await authLog(request)).revoked).toBe(false);
});

test("연결 직후 화면을 열 때처럼 같은 만료 세션으로 요청이 동시에 몰려도 재사용 감지에 걸리지 않는다", async ({ request }) => {
  const cookie = await expiredSessionCookie(request);
  const paths = ["/settings?calendar=connected", "/api/calendar/status", "/api/calendar/status", "/"];
  const responses = await Promise.all(paths.map((path) => request.get(path, { headers: { cookie }, maxRedirects: 0 })));
  for (const res of responses) expect(res.status()).toBeLessThan(500);
  const { revoked, log } = await authLog(request);
  expect(revoked).toBe(false);
  expect(log.some((l) => l.result === "REUSE-DETECTED")).toBe(false);
  expect(log[0].result).toBe("rotated");
});
