// E2E용 가짜 Supabase REST 서버 (FR-32). 앱의 "서버"가 서비스 키로 공유된 공지를 읽는 요청을 받는다.
// 브라우저 쪽 요청은 테스트가 page.route로 가로채지만, 서버 컴포넌트의 요청은 가로챌 수 없어서 따로 둔다.
// 주소 localhost:54399은 playwright.config.ts의 가짜 NEXT_PUBLIC_SUPABASE_URL과 같다. 실제 DB에는 닿지 않는다.
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 54399);

const U1 = "00000000-0000-0000-0000-0000000000a1";
const OTHER = "00000000-0000-0000-0000-0000000000b2";
export const IDS = {
  valid: "e2e-valid-share-00001",
  expired: "e2e-expired-share-001",
  stoppable: "e2e-stoppable-share-1",
};

const RAW = "12월 10일 19시까지 특강 신청서를 내 주세요.\n준비물은 학생증이에요. 늦으면 참여가 어려워요.";
const noticeRow = (id, shareId, expires) => ({
  id, user_id: U1, title: "공유 특강 안내", raw_text: RAW, notice_date: "2026-12-09", source: "text",
  created_at: "2026-12-09T00:00:00+00:00", share_id: shareId, share_expires_at: expires,
});
const item = (noticeId, userId, id, position, extra) => ({
  notice_id: noticeId, id, user_id: userId, position, type: "todo", text: id, detail: null,
  due_date: null, due_time: null, due_raw: null, evidence: null, needs_review: false, review_reasons: [],
  origin: "ai", done: false, gcal_event_id: null, memo: { links: [], facts: [] }, ...extra,
});
const itemsFor = (noticeId) => [
  item(noticeId, U1, "i-deadline", 0, {
    type: "deadline", text: "특강 신청서 내기", due_date: "2026-12-10", due_time: "19:00:00", due_raw: "12월 10일 19시",
    evidence: { quote: "12월 10일 19시까지 특강 신청서를 내 주세요", start: 0, end: 27 },
    done: true, memo: { links: [], facts: [], note: "비밀 메모" },
  }),
  item(noticeId, U1, "i-todo", 1, {
    text: "학생증 챙기기", evidence: { quote: "준비물은 학생증이에요", start: 29, end: 40 },
  }),
  item(noticeId, U1, "i-risk", 2, { type: "risk", text: "늦으면 참여가 어려워요" }),
  item(noticeId, OTHER, "i-other-user", 0, { text: "다른 사람의 항목" }), // 섞여 나오면 안 된다
];

const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
const seed = () => ({
  notices: [
    noticeRow("n-valid", IDS.valid, inDays(20)),
    noticeRow("n-expired", IDS.expired, "2020-01-01T00:00:00+00:00"),
    noticeRow("n-stoppable", IDS.stoppable, inDays(20)),
    noticeRow("n-private", null, null),
  ],
  items: ["n-valid", "n-expired", "n-stoppable", "n-private"].flatMap(itemsFor),
});
let db = seed();

function filter(rows, params) {
  let out = rows;
  for (const [key, value] of params) {
    if (["select", "order", "limit", "offset"].includes(key)) continue;
    if (value.startsWith("eq.")) out = out.filter((row) => String(row[key]) === value.slice(3));
  }
  const order = params.get("order");
  if (order) {
    const [col, dir] = order.split(".");
    out = [...out].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (dir === "desc" ? -1 : 1));
  }
  const limit = params.get("limit");
  return limit ? out.slice(0, Number(limit)) : out;
}

// ---- 로그인(Auth) 흉내: 갱신 토큰 회전·재사용 감지(간격 10초)를 실제 Supabase처럼 센다 (세션 풀림 조사용) ----
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const AUTH_USER = { id: U1, aud: "authenticated", role: "authenticated", email: "e2e@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
// big: 사용자 정보(구글 프로필 등)가 커서 세션 쿠키가 여러 조각(.0 .1 …)으로 나뉘는 경우를 흉내 낸다
const makeSession = (seq, expiresInSec, big = auth.big) => {
  const exp = Math.floor(Date.now() / 1000) + expiresInSec;
  return {
    access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: U1, aud: "authenticated", role: "authenticated", email: AUTH_USER.email, exp, session_id: "s1" })}.sig${seq}`,
    token_type: "bearer", expires_in: expiresInSec, expires_at: exp, refresh_token: `rt-${seq}`, user: big ? { ...AUTH_USER, user_metadata: { avatar: "x".repeat(big) } } : AUTH_USER,
  };
};
let auth = { seq: 1, used: new Map(), revoked: false, log: [], big: 0, mode: "ok" };
const resetAuth = () => (auth = { seq: 1, used: new Map(), revoked: false, log: [], big: 0, mode: "ok" });

function refresh(token) {
  if (auth.mode === "fail400") { auth.log.push({ token, result: "rejected-400" }); return [400, { code: "refresh_token_not_found", message: "Invalid Refresh Token: Refresh Token Not Found" }]; }
  if (auth.mode === "fail500") { auth.log.push({ token, result: "server-500" }); return [500, { message: "boom" }]; }
  const used = auth.used.get(token);
  if (auth.revoked) { auth.log.push({ token, result: "revoked" }); return [400, { code: "refresh_token_not_found", message: "Invalid Refresh Token" }]; }
  if (used) {
    if (Date.now() - used.at <= 10_000) { auth.log.push({ token, result: "reuse-ok" }); return [200, used.session]; }
    auth.revoked = true; // 재사용 감지: 세션 전체를 끊는다
    auth.log.push({ token, result: "REUSE-DETECTED" });
    return [400, { code: "refresh_token_already_used", message: "Invalid Refresh Token: Already Used" }];
  }
  const session = makeSession(++auth.seq, 3600);
  auth.used.set(token, { at: Date.now(), session });
  auth.log.push({ token, result: "rotated", next: session.refresh_token });
  return [200, session];
}

createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://localhost:${port}`);
  const send = (status, body) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (url.pathname === "/__health") return send(200, { ok: true });
  if (url.pathname === "/__auth/session") {
    // 만료된 접근 토큰 + 처음 갱신 토큰 (쿠키에 넣어 쓴다)
    resetAuth();
    auth.big = Number(url.searchParams.get("big") ?? 0);
    auth.mode = url.searchParams.get("mode") ?? "ok"; // ok | fail400(갱신이 400으로 거절) | fail500(서버 오류)
    return send(200, { ...makeSession(1, -600), refresh_token: "rt-1" });
  }
  if (url.pathname === "/__auth/log") return send(200, { revoked: auth.revoked, log: auth.log });
  if (url.pathname === "/auth/v1/token" && request.method === "POST") {
    let body = "";
    request.on("data", (c) => (body += c));
    request.on("end", () => {
      const token = (JSON.parse(body || "{}").refresh_token) ?? "";
      const [status, payload] = refresh(token);
      send(status, payload);
    });
    return;
  }
  if (url.pathname === "/auth/v1/user") return auth.revoked ? send(401, { message: "invalid" }) : send(200, AUTH_USER);
  if (url.pathname === "/__reset") {
    resetAuth();
    db = seed();
    return send(200, { ok: true });
  }
  // 테스트가 "공유 중지"를 흉내 낸다: 그 공유 id를 끊는다(실제로는 /api/share/stop이 DB에서 하는 일)
  if (url.pathname.startsWith("/__stop/")) {
    const id = decodeURIComponent(url.pathname.slice("/__stop/".length));
    for (const row of db.notices) if (row.share_id === id) Object.assign(row, { share_id: null, share_expires_at: null });
    return send(200, { ok: true });
  }
  const match = url.pathname.match(/^\/rest\/v1\/(notices|items)$/);
  if (match && request.method === "GET") return send(200, filter(db[match[1]], url.searchParams));
  return send(404, { message: "not found" });
}).listen(port, () => console.log(`fake supabase on ${port}`));
