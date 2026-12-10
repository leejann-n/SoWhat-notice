// POST /api/calendar/disconnect { deleteCalendar } — 구글 캘린더 연결 해제 (FR-30)
import { googleCreds, isSameOrigin } from "@/lib/server/gcal/env";
import { disconnectUser } from "@/lib/server/gcal/disconnect";
import { getAdminClient } from "@/lib/server/supabaseAdmin";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ message: "허용되지 않은 요청이에요" }, { status: 403 });
  const { data } = await (await getServerClient()).auth.getUser();
  if (!data.user) return Response.json({ message: "로그인이 필요해요" }, { status: 401 });
  const creds = googleCreds();
  if (!creds) return Response.json({ message: "지금은 연결을 해제할 수 없어요" }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { deleteCalendar?: unknown } | null;
  const result = await disconnectUser(data.user.id, { deleteCalendar: body?.deleteCalendar === true }, { admin: getAdminClient(), ...creds });
  return Response.json({ ok: true, ...result });
}
