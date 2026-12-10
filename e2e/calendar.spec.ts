import { expect, test } from "@playwright/test";

// 구글 캘린더 자동 동기화 (FR-30). 실제 구글에는 닿지 않는다. 연결·동기화 자체는 단위·통합 테스트가 맡는다.
test("설정: 비로그인이면 연결 버튼 대신 로그인 모달이 열린다", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "구글 캘린더 자동 동기화" })).toBeVisible();
  await expect(page.getByText("[고급] → [이동]을 눌러 진행해 주세요")).toBeVisible();
  await expect(page.getByRole("link", { name: "구글 캘린더 연결" })).toHaveCount(0);
  await page.getByRole("button", { name: "로그인하고 연결하기" }).click();
  await expect(page.getByRole("dialog", { name: "어디서든 이어서 보려면" })).toBeVisible();
});

test("연결 시작 주소는 로그인하지 않았거나 설정이 없으면 구글로 보내지 않는다", async ({ request }) => {
  const res = await request.get("/api/calendar/connect", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  const location = res.headers()["location"] ?? "";
  expect(location).toMatch(/\/settings\?calendar=(login|unavailable)$/);
  expect(location).not.toContain("accounts.google.com");
});

test("동기화·해제·알림 API는 로그인 없이는 거절하고, 크론은 비밀 값 없이는 거절한다", async ({ request }) => {
  for (const path of ["/api/calendar/sync", "/api/calendar/disconnect", "/api/calendar/reminders"]) {
    expect((await request.post(path, { data: {} })).status()).toBe(401);
  }
  expect((await request.get("/api/calendar/status")).status()).toBe(401);
  expect((await request.get("/api/cron/calendar")).status()).toBe(401);
  expect((await request.get("/api/cron/calendar", { headers: { authorization: "Bearer guess" } })).status()).toBe(401);
});

test("연결 결과 안내: 거절하고 돌아온 주소를 열어도 화면이 깨지지 않는다 (비로그인)", async ({ page }) => {
  await page.goto("/settings?calendar=denied");
  await expect(page.getByRole("heading", { name: "캘린더 구독" })).toBeVisible();
});
