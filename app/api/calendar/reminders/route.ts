// POST /api/calendar/reminders { reminders: ["30m","1d"] } — 알림 선택을 저장하고 바로 반영 (FR-30)
import { parseReminders } from "@/lib/calendar/gcal";
import { googleCreds, isSameOrigin } from "@/lib/server/gcal/env";
import { syncUser } from "@/lib/server/gcal/sync";
import { getAdminClient } from "@/lib/server/supabaseAdmin";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ message: "허용되지 않은 요청이에요" }, { status: 403 });
  const supabase = await getServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return Response.json({ message: "로그인이 필요해요" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { reminders?: unknown } | null;
  if (!Array.isArray(body?.reminders)) return Response.json({ message: "알림 값이 올바르지 않아요" }, { status: 400 });
  const reminders = parseReminders(body.reminders);

  const saved = await supabase.from("calendar_links").update({ reminders }).eq("user_id", data.user.id);
  if (saved.error) return Response.json({ message: "알림을 저장하지 못했어요" }, { status: 500 });

  const creds = googleCreds();
  const sync = creds
    ? await syncUser(data.user.id, { admin: getAdminClient(), appOrigin: new URL(request.url).origin, ...creds })
    : { status: "not_connected" as const };
  return Response.json({ reminders, sync });
}
