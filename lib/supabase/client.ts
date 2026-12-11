// 브라우저용 Supabase 클라이언트. 공개용(anon) 키만 쓴다.
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { diagFetch } from "@/lib/client/authDiag";

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

let client: SupabaseClient | undefined;

export function getBrowserClient(): SupabaseClient {
  client ??= createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: diagFetch } }, // 갱신 요청의 결과(상태·오류 코드)만 진단 기록용으로 기억한다
  );
  return client;
}
