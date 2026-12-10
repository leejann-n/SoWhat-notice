// GET /api/cron/calendar — 하루 1번, 연결한 모든 사용자의 캘린더를 따라잡는다 (FR-30, Vercel Cron)
// Vercel이 CRON_SECRET 환경 변수 값을 Authorization: Bearer 로 붙여 부른다. 값이 없으면 항상 거절한다.
import { timingSafeEqual } from "node:crypto";
import { googleCreds } from "@/lib/server/gcal/env";
import { syncUser } from "@/lib/server/gcal/sync";
import { getAdminClient } from "@/lib/server/supabaseAdmin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const BUDGET_MS = 50_000;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ message: "허용되지 않은 요청이에요" }, { status: 401 });
  const creds = googleCreds();
  if (!creds) return Response.json({ synced: 0, skipped: "not_configured" });

  const admin = getAdminClient();
  // 권한을 철회한 사용자(reconnect)는 건너뛴다. 다시 연결해야 하기 때문이다
  const { data, error } = await admin
    .from("calendar_links")
    .select("user_id")
    .not("google_refresh_token", "is", null)
    .neq("sync_state", "reconnect");
  if (error) return Response.json({ message: "목록을 읽지 못했어요" }, { status: 500 });

  const started = Date.now();
  const counts = { ok: 0, error: 0, reconnect: 0, left: 0 };
  const users = (data ?? []) as { user_id: string }[];
  for (const [index, { user_id }] of users.entries()) {
    if (Date.now() - started > BUDGET_MS) {
      counts.left = users.length - index;
      break;
    }
    const result = await syncUser(user_id, { admin, appOrigin: new URL(request.url).origin, ...creds });
    if (result.status === "ok") counts.ok += 1;
    else if (result.status === "reconnect") counts.reconnect += 1;
    else counts.error += 1;
  }
  return Response.json(counts);
}
