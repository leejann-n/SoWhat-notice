// POST /api/calendar/sync — 지금 데이터를 구글 캘린더에 맞춘다 (FR-30). 사용자는 세션에서만 정한다
import { googleCreds, isSameOrigin } from "@/lib/server/gcal/env";
import { syncUser } from "@/lib/server/gcal/sync";
import { getAdminClient } from "@/lib/server/supabaseAdmin";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return Response.json({ message: "허용되지 않은 요청이에요" }, { status: 403 });
  const { data } = await (await getServerClient()).auth.getUser();
  if (!data.user) return Response.json({ message: "로그인이 필요해요" }, { status: 401 });
  const creds = googleCreds();
  if (!creds) return Response.json({ status: "unavailable" }); // 서버 설정이 없다. 연결 안 됨과 다른 상태다

  const result = await syncUser(data.user.id, { admin: getAdminClient(), appOrigin: new URL(request.url).origin, ...creds });
  return Response.json(result);
}
