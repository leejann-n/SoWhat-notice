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
