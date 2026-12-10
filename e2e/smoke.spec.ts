import { expect, test } from "@playwright/test";

// 빌드한 앱(next build && next start)을 그대로 확인한다

test("홈이 열린다", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.getByText("그래서 뭐 해?")).toBeVisible();
});

test("개발 전용 쇼케이스는 배포 빌드에서 404다", async ({ page }) => {
  const response = await page.goto("/dev/ui");
  expect(response?.status()).toBe(404);
});

test("Pretendard가 빌드한 앱에서도 불러와진다", async ({ page }) => {
  await page.goto("/");
  const loaded = await page.evaluate(async () => {
    await document.fonts.load("400 15px pretendard");
    return [...document.fonts].some((f) => /pretendard/i.test(f.family) && f.status === "loaded");
  });
  expect(loaded).toBe(true);
});

test("개인정보처리방침: 홈 하단 링크로 열리고, 로그인 없이 읽을 수 있다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "개인정보처리방침" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: "개인정보처리방침" })).toBeVisible();
  await expect(page.getByText("Anthropic API로 전송")).toBeVisible();
  await expect(page.getByRole("link", { name: "jeaeun02@gmail.com" })).toHaveAttribute(
    "href",
    "mailto:jeaeun02@gmail.com",
  );
  await expect(page).toHaveTitle("개인정보처리방침 · 그래서 뭐 해?");
  await page.getByRole("link", { name: "홈으로 돌아가기" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("/privacy는 주소로 바로 열리고 가로로 넘치지 않는다", async ({ page }) => {
  const response = await page.goto("/privacy");
  expect(response?.status()).toBe(200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("로그인 창의 개인정보처리방침 링크는 새 탭으로 열린다", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "로그인" }).first().click();
  const link = page.getByRole("dialog").getByRole("link", { name: "개인정보처리방침" });
  const [popup] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await expect(popup).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("dialog")).toBeVisible(); // 원래 창의 로그인 창은 그대로
});
