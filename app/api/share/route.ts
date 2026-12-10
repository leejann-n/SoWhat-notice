// POST /api/share { noticeId } — 읽기 전용 공유 링크 켜기 (FR-32)
// 로그인한 본인의 공지만. 지금 사용자는 요청 내용이 아니라 세션에서만 정한다(RLS도 한 번 더 막는다).
import { nanoid } from "nanoid";
import { SHARE_MESSAGES } from "@/lib/share/rules";
import { isSameOrigin } from "@/lib/server/sameOrigin";
import { createShare } from "@/lib/server/share";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const fail = (status: number, message: string) => Response.json({ message }, { status });
const SHARE_ID_LENGTH = 21;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail(403, "허용되지 않은 요청이에요");
  const supabase = await getServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail(401, "로그인이 필요해요");

  const body = (await request.json().catch(() => null)) as { noticeId?: unknown } | null;
  const noticeId = typeof body?.noticeId === "string" ? body.noticeId : "";
  if (!noticeId || noticeId.length > 64) return fail(400, "공지를 알 수 없어요");

  try {
    const info = await createShare(supabase, noticeId, new Date(), () => nanoid(SHARE_ID_LENGTH));
    if (!info) return fail(404, SHARE_MESSAGES.saveFirst);
    return Response.json(info);
  } catch {
    return fail(500, SHARE_MESSAGES.failed);
  }
}
