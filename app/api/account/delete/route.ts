// POST /api/account/delete — 회원 탈퇴 (FR-28)
// 계정을 지우면 profiles·notices·items·calendar_links가 on delete cascade로 함께 즉시 삭제된다.
// 지울 사용자는 요청 내용이 아니라 로그인 세션에서만 정한다.
import { getAdminClient } from "@/lib/server/supabaseAdmin";
import { getServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const fail = (status: number, message: string) => Response.json({ message }, { status });

export async function POST(request: Request) {
  // 다른 사이트에서 이 주소로 몰래 보내는 요청을 막는다 (삭제는 되돌릴 수 없다)
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return fail(403, "허용되지 않은 요청이에요");

  const supabase = await getServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return fail(401, "로그인이 필요해요");

  const { error } = await getAdminClient().auth.admin.deleteUser(data.user.id);
  if (error) return fail(500, "탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요");

  try {
    await supabase.auth.signOut(); // 쿠키를 지운다. 이미 사라진 계정이라 실패해도 탈퇴는 끝난 것이다
  } catch {
    // 무시
  }
  return Response.json({ ok: true });
}
