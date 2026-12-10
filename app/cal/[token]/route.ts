// GET /cal/{token}.ics — 구독용 iCalendar 피드 (FR-31)
// 로그인 쿠키가 없는 캘린더 앱이 부르는 주소라 토큰이 곧 열쇠다.
// 서비스 키로 토큰의 주인(user_id) 한 명의 데이터만 읽는다. 토큰·내용은 로그에 남기지 않는다.
import { buildFeed } from "@/lib/calendar/feed";
import { parseFeedToken } from "@/lib/calendar/token";
import { getAdminClient } from "@/lib/server/supabaseAdmin";
import { loadNotices } from "@/lib/server/notices";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = parseFeedToken((await params).token);
  if (!token) return notFound();

  try {
    const admin = getAdminClient();
    const link = await admin.from("calendar_links").select("user_id").eq("ics_token", token).maybeSingle();
    if (link.error) throw link.error;
    if (!link.data) return notFound();
    const userId = (link.data as { user_id: string }).user_id;

    const feed = buildFeed(await loadNotices(admin, userId), new Date());
    return new Response(feed, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="sowhat.ics"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("Service Unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
