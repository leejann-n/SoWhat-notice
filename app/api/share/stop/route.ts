// POST /api/share/stop { noticeId } — 공유 중지: 링크를 바로 닫는다 (FR-32)
import { isSameOrigin } from "@/lib/server/sameOrigin";
import { stopShare } from "@/lib/server/share";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const fail = (status: number, message: string) => Response.json({ message }, { status });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail(403, "허용되지 않은 요청이에요");
  const supabase = await getServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail(401, "로그인이 필요해요");

  const body = (await request.json().catch(() => null)) as { noticeId?: unknown } | null;
  const noticeId = typeof body?.noticeId === "string" ? body.noticeId : "";
  if (!noticeId || noticeId.length > 64) return fail(400, "공지를 알 수 없어요");

  try {
    await stopShare(supabase, noticeId); // 이미 끈 공지여도 성공으로 본다
    return Response.json({ ok: true });
  } catch {
    return fail(500, "공유를 멈추지 못했어요. 잠시 후 다시 시도해 주세요");
  }
}
