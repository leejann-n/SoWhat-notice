import { defineConfig, devices } from "@playwright/test";

// 기본 E2E는 빌드한 앱(next build && next start)으로 돌린다. 배포와 같은 모습을 보기 위해서다.
// /dev/ui 쇼케이스는 개발 환경에서만 열리므로 개발 서버를 쓰는 별도 프로젝트로 분리한다 (D32).
const APP_PORT = Number(process.env.E2E_APP_PORT ?? 3000);
const DEV_PORT = Number(process.env.E2E_DEV_PORT ?? 3100);
const SHOWCASE = /ui-showcase\.spec\.ts/;

// 로그인은 실제 Supabase 없이 시험한다: 주소·키는 가짜 값이고, 테스트가 요청을 가로채 모의한다.
// (프로세스 환경 변수가 .env.local보다 우선하므로 개발자의 실제 프로젝트에는 닿지 않는다)
const FAKE_SUPABASE = {
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54399",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "e2e-service-key",
};

// 홈(`/`)은 sw_seen·로그인 쿠키가 모두 없는 첫 방문만 소개 화면(/welcome)으로 보낸다 (D52).
// 기존 시험은 "이미 소개를 거친 사람"으로 시작하도록 쿠키를 전역으로 심고, 소개 시험(welcome.spec.ts)만 쿠키 없이 돌린다.
const SEEN_STATE = {
  cookies: [{ name: "sw_seen", value: "1", domain: "localhost", path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" as const }],
  origins: [],
};

const desktop = { viewport: { width: 1280, height: 800 } };
const mobile = { viewport: { width: 390, height: 844 } };

export default defineConfig({
  testDir: "./e2e",
  retries: 1, // 재시도로 통과한 테스트는 flaky로 따로 보고한다
  expect: { timeout: 15_000 }, // 분석·저장 뒤 화면 이동을 기다리는 expect (기본 5초)
  use: { storageState: SEEN_STATE },
  workers: 1, // 서버 두 대가 막 떴을 때 첫 요청이 몰리면 느려져서 하나씩 돌린다
  projects: [
    // 빌드한 앱
    { name: "desktop", testIgnore: SHOWCASE, use: { ...desktop, baseURL: `http://localhost:${APP_PORT}` } },
    { name: "mobile", testIgnore: SHOWCASE, use: { ...mobile, baseURL: `http://localhost:${APP_PORT}` } },
    // 개발 서버 (쇼케이스만)
    // Safari 엔진(WebKit): 핵심 흐름(던지기 → 결과 → 체크)만 돌린다. 실패하면 고치지 않고 docs/QUALITY.md에 목록만 남긴다
    {
      name: "webkit",
      testMatch: /core-flow\.spec\.ts/,
      use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 800 }, baseURL: `http://localhost:${APP_PORT}` },
    },
    // 개발 서버 (쇼케이스만)
    { name: "showcase-desktop", testMatch: SHOWCASE, use: { ...desktop, baseURL: `http://localhost:${DEV_PORT}` } },
    { name: "showcase-mobile", testMatch: SHOWCASE, use: { ...mobile, baseURL: `http://localhost:${DEV_PORT}` } },
  ],
  webServer: [
    {
      // 공유 링크(FR-32): 서버가 서비스 키로 읽는 요청을 받는 가짜 Supabase (주소는 위 FAKE_SUPABASE와 같다)
      command: "node e2e/fake-supabase.mjs 54399",
      url: "http://localhost:54399/__health",
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `npm run build && npm run start -- -p ${APP_PORT}`,
      url: `http://localhost:${APP_PORT}`,
      reuseExistingServer: false, // 개발 서버가 떠 있어도 그걸 빌드한 앱으로 착각하지 않는다
      timeout: 300_000,
      // 구글 연결 시작 라우트가 열리도록 가짜 구글 값을 준다(실제 구글에는 닿지 않는다). 세션 쿠키 시험용(session.spec.ts)
      env: {
        ...FAKE_SUPABASE,
        GOOGLE_CLIENT_ID: "e2e-google-id",
        GOOGLE_CLIENT_SECRET: "e2e-google-secret",
        TOKEN_ENCRYPTION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
      },
    },
    {
      // 빌드가 끝나 앱이 뜬 뒤에 개발 서버를 시작한다 (같은 .next를 동시에 쓰지 않게)
      command: `node e2e/dev-after-app.mjs http://localhost:${APP_PORT} ${DEV_PORT}`,
      url: `http://localhost:${DEV_PORT}`,
      reuseExistingServer: false,
      timeout: 420_000,
      env: FAKE_SUPABASE,
    },
  ],
});
