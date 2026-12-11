// README용 스크린샷·데모 GIF 자동 생성. 실행: npm run screenshots
// 로컬에서 "빌드한 앱 + 가짜 Supabase(e2e/fake-supabase.mjs)"를 띄우고, 예시 공지(예시 B)와 모의 AI 응답만 쓴다.
// 실제 계정·실제 Supabase·실제 AI에는 닿지 않는다(주소·키는 가짜 값). 결과: docs/images/*.jpg (장당 300KB 이하), demo.gif
import { chromium, type BrowserContext, type Page } from "@playwright/test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AnalyzeEvent } from "../../lib/ai/protocol";
import type { ChatEvent } from "../../lib/chat/protocol";
import { exampleB } from "../../e2e/fixtures/results";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "docs/images");
const TMP = path.join(ROOT, "test-results/screenshots-tmp");
const APP_PORT = 3400;
const FAKE_PORT = 54499;
const BASE = `http://localhost:${APP_PORT}`;
const FAKE = `http://localhost:${FAKE_PORT}`;
const NOW = "2026-12-09T13:00:00+09:00"; // 예시 공지의 "오늘"과 맞춘다
const MAX_BYTES = 300 * 1024;

const ndjson = (events: (AnalyzeEvent | ChatEvent)[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";
const procs: ChildProcess[] = [];

function start(cmd: string, args: string[], env: Record<string, string> = {}) {
  const child = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: "ignore", shell: process.platform === "win32" });
  procs.push(child);
  return child;
}
function stopAll() {
  for (const p of procs) {
    if (!p.pid) continue;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" });
    else p.kill();
  }
}
async function waitFor(url: string, ms = 120_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`서버가 뜨지 않았어요: ${url}`);
}

async function shot(page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }) {
  const file = path.join(OUT, `${name}.jpg`);
  for (const quality of [88, 80, 72, 64, 56]) {
    const buf = await page.screenshot({ type: "jpeg", quality, clip });
    writeFileSync(file, buf);
    if (buf.length <= MAX_BYTES) return console.log(`${name}.jpg ${(buf.length / 1024).toFixed(0)}KB (q${quality})`);
  }
  throw new Error(`${name}.jpg가 300KB를 넘어요`);
}

async function newContext(browser: Awaited<ReturnType<typeof chromium.launch>>, width: number, height: number, extra: { video?: boolean } = {}) {
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    ...(extra.video ? { recordVideo: { dir: TMP, size: { width, height } } } : {}),
  });
  await context.addCookies([{ name: "sw_seen", value: "1", url: BASE }]);
  return context;
}

async function mockAnalyze(page: Page) {
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: ndjson([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result: exampleB() }]),
    }),
  );
}

async function main() {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  mkdirSync(OUT, { recursive: true });

  // 가짜 값만 준다: 개발자의 .env.local(실제 키)보다 프로세스 환경 변수가 우선한다
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: FAKE,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "screenshot-anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "screenshot-service-key",
    ANTHROPIC_API_KEY: "",
  };
  start("node", ["e2e/fake-supabase.mjs", String(FAKE_PORT)]);
  await waitFor(`${FAKE}/__health`);
  const build = spawnSync("npm", ["run", "build"], { cwd: ROOT, env: { ...process.env, ...env }, stdio: "ignore", shell: process.platform === "win32" });
  if (build.status !== 0) throw new Error("빌드 실패");
  start("npm", ["run", "start", "--", "-p", String(APP_PORT)], env);
  await waitFor(BASE);

  const browser = await chromium.launch();
  try {
    // ---- 1280px ----
    const desktop = await newContext(browser, 1280, 800);
    const page = await desktop.newPage();
    await page.clock.setSystemTime(NOW);

    // 소개 (쿠키 없이 열면 소개로 간다 → 직접 연다). 애니메이션이 끝난 뒤
    await page.goto("/welcome");
    await page.waitForTimeout(4500);
    await shot(page, "welcome-desktop");

    // 새 공지 입력 (예시 B를 채운 상태)
    await mockAnalyze(page);
    await page.goto("/new?example=b");
    await page.getByRole("button", { name: /쭉 정리하기/ }).waitFor();
    await page.waitForTimeout(500);
    await shot(page, "new-notice-desktop");

    // 결과 (근거 형광펜). 첫 카드를 눌러 원문 근거를 강조
    await page.getByRole("button", { name: /쭉 정리하기/ }).click();
    await page.waitForURL(/\/notice\/[\w-]{10}$/);
    await page.locator("mark[data-evidence]").first().waitFor();
    await page.waitForTimeout(600);
    await shot(page, "result-desktop");
    await page.getByRole("button", { name: "저장", exact: true }).click();
    await page.waitForURL(/\/$/);

    // 홈 달력
    await page.getByRole("radio", { name: /달력/ }).click();
    await page.getByText("저장했어요").waitFor({ state: "hidden", timeout: 15_000 }); // 토스트가 가리지 않게
    await page.waitForTimeout(500);
    await shot(page, "home-calendar-desktop");

    // 쭉이에게 묻기 (모의 답: 저장된 첫 마감 카드와 출처)
    await page.route("**/api/chat", async (route) => {
      const body = route.request().postDataJSON() as { items: { id: string; type: string }[] };
      const id = (body.items.find((i) => i.type === "deadline") ?? body.items[0]).id;
      await route.fulfill({
        status: 200,
        contentType: "application/x-ndjson; charset=utf-8",
        body: ndjson([{ stage: "search" }, { stage: "answer" }, { stage: "done", result: { text: "특강 신청은 오늘 밤 11시까지예요.", item_ids: [id], citations: [] } }]),
      });
    });
    await page.goto("/ask");
    const input = page.getByRole("textbox", { name: "쭉이에게 질문" });
    await input.fill("특강 신청 언제까지야?");
    await input.press("Enter");
    await page.getByText(/출처 ·/).waitFor();
    await page.waitForTimeout(600);
    await shot(page, "ask-desktop");

    // 공유 화면 (가짜 DB의 예시 공지)
    await page.goto("/s/e2e-valid-share-00001");
    await page.getByRole("heading", { level: 1, name: "공유 특강 안내" }).waitFor();
    await page.waitForTimeout(500);
    await shot(page, "share-desktop");
    await desktop.close();

    // 설정의 캘린더 동기화: 가짜 로그인(가짜 사용자) + 모의 연결 상태
    const loggedIn = await newContext(browser, 1280, 800);
    const session = await (await fetch(`${FAKE}/__auth/session`)).json();
    await loggedIn.addCookies([{ name: "sb-localhost-auth-token", value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`, url: BASE }]);
    const sp = await loggedIn.newPage();
    await sp.clock.setSystemTime(NOW);
    await sp.route("**/rest/v1/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
    await sp.route("**/api/calendar/status", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ available: true, connected: true, state: "ok", lastSyncedAt: "2026-12-09T03:50:00.000Z", count: 4, reminders: ["30m"] }),
      }),
    );
    await sp.goto("/settings");
    await sp.getByRole("heading", { name: "구글 캘린더 자동 동기화" }).waitFor();
    await sp.getByText(/동기화됨/).waitFor();
    await sp.waitForTimeout(500);
    await sp.getByRole("heading", { name: "구글 캘린더 자동 동기화" }).scrollIntoViewIfNeeded();
    await shot(sp, "settings-calendar-desktop", { x: 0, y: 0, width: 1280, height: 660 }); // 아래쪽 구독 주소 영역은 가짜 서버라 비어 있어 자른다
    await loggedIn.close();

    // ---- 375px: 소개·결과·홈 ----
    const mobile = await newContext(browser, 375, 812);
    const mp = await mobile.newPage();
    await mp.clock.setSystemTime(NOW);
    await mp.goto("/welcome");
    await mp.waitForTimeout(4500);
    await shot(mp, "welcome-mobile");
    await mockAnalyze(mp);
    await mp.goto("/new?example=b");
    await mp.getByRole("button", { name: /쭉 정리하기/ }).click();
    await mp.waitForURL(/\/notice\/[\w-]{10}$/);
    await mp.getByRole("radio", { name: "원문" }).click(); // 모바일은 원문·카드가 탭으로 나뉜다. 근거 형광펜이 보이는 원문 탭
    await mp.locator("mark[data-evidence]").first().waitFor();
    await mp.waitForTimeout(600);
    await shot(mp, "result-mobile");
    await mp.getByRole("button", { name: "저장", exact: true }).click();
    await mp.waitForURL(/\/$/);
    await mp.getByText("저장했어요").waitFor({ state: "hidden", timeout: 15_000 });
    await mp.waitForTimeout(600);
    await shot(mp, "home-mobile");
    await mobile.close();

    // ---- 데모 GIF: 새 공지 → 결과 카드 → 체크 ----
    await makeGif(browser);
  } finally {
    await browser.close();
  }
}

async function makeGif(browser: Awaited<ReturnType<typeof chromium.launch>>) {
  const ff = spawnSync("ffmpeg", ["-version"], { stdio: "ignore", shell: true });
  if (ff.status !== 0) return console.log("ffmpeg가 없어 GIF는 건너뛰어요");
  const context: BrowserContext = await newContext(browser, 960, 600, { video: true });
  const page = await context.newPage();
  await page.clock.setSystemTime(NOW);
  await mockAnalyze(page);
  await page.goto("/new?example=b");
  await page.waitForTimeout(2200);
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await page.waitForURL(/\/notice\/[\w-]{10}$/);
  await page.locator("mark[data-evidence]").first().waitFor();
  await page.waitForTimeout(2800);
  const boxes = page.getByRole("checkbox");
  await boxes.nth(0).check();
  await page.waitForTimeout(1500);
  await boxes.nth(1).check();
  await page.waitForTimeout(2200);
  const video = page.video();
  await context.close();
  const src = await video!.path();
  const gif = path.join(OUT, "demo.gif");
  const palette = path.join(TMP, "palette.png");
  const filters = "fps=10,scale=800:-1:flags=lanczos";
  spawnSync("ffmpeg", ["-y", "-i", src, "-vf", `${filters},palettegen=max_colors=96`, palette], { stdio: "ignore" });
  spawnSync("ffmpeg", ["-y", "-i", src, "-i", palette, "-lavfi", `${filters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4`, gif], { stdio: "ignore" });
  console.log(`demo.gif ${(statSync(gif).size / 1024).toFixed(0)}KB`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    stopAll();
    rmSync(TMP, { recursive: true, force: true });
  });
