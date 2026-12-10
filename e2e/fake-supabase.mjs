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

createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://localhost:${port}`);
  const send = (status, body) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (url.pathname === "/__health") return send(200, { ok: true });
  if (url.pathname === "/__reset") {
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
