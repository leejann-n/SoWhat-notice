// 구글 로그인·이메일 매직 링크에서 돌아오는 주소 (FR-25)
import { NextResponse, type NextRequest } from "next/server";
import { classifyAuthError, safeNextPath } from "@/lib/supabase/callback";
import { getServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"));
  const back = (login: string) => {
    const target = new URL(next, origin);
    target.searchParams.set("login", login);
    return NextResponse.redirect(target);
  };

  const failure = classifyAuthError({
    error: searchParams.get("error"),
    error_code: searchParams.get("error_code"),
    error_description: searchParams.get("error_description"),
  });
  if (failure) return back(failure); // 취소·만료: 원래 화면으로 돌아가고 데이터는 그대로

  const code = searchParams.get("code");
  if (!code) return back("failed");

  const supabase = await getServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return back(error.code === "otp_expired" ? "expired" : "failed");

  return NextResponse.redirect(new URL(next, origin));
}
