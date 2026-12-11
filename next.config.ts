import type { NextConfig } from "next";
import { welcomeRedirects } from "./lib/core/welcome";

// 빌드(배포) id: 로그인 풀림 진단 기록과 서버 [auth] 로그에 남긴다. 비밀 값이 아니다.
// Vercel에서는 커밋 7자리와 배포 id 끝 6자리(같은 커밋을 다시 배포해도 달라진다), 로컬은 "local"
const sha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
const deployment = process.env.VERCEL_DEPLOYMENT_ID?.replace(/^dpl_/, "").slice(-6);
const BUILD_ID = [sha, deployment].filter(Boolean).join("-") || "local";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  // 처음 온 사람(sw_seen도 로그인 쿠키도 없음)만 홈에서 소개 화면으로 보낸다 (D52). 로그인 쿠키 이름은 읽기만 한다
  redirects: async () => welcomeRedirects(process.env.NEXT_PUBLIC_SUPABASE_URL),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
