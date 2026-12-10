// 서비스 키로 만든 관리자 클라이언트. RLS를 건너뛰므로 서버 코드에서만, 꼭 필요한 곳(탈퇴)에서만 쓴다.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function getAdminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase 서비스 키가 설정되지 않았어요");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
