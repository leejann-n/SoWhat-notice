import { expect, test } from "@playwright/test";

const SECTIONS = [
  "colors", "type", "button", "stamp", "itemcard", "notecard", "progress", "mascot", "skeleton", "overlay",
];

test.describe("/dev/ui 쇼케이스", () => {
  test.beforeEach(async ({ page }) => {
    // 개발 서버는 load 이벤트가 늦을 때가 있어 DOM이 준비되면 시작하고, 요소는 expect가 기다린다
    await page.goto("/dev/ui", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("ui-overlay")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
  });

  test("모든 컴포넌트가 보이고 가로로 넘치지 않는다", async ({ page }, info) => {
    for (const id of SECTIONS) await expect(page.getByTestId(`ui-${id}`)).toBeVisible();

    const overflow = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      // 섹션 안에서 바깥으로 삐져나온 자식
      wide: [...document.querySelectorAll<HTMLElement>("[data-testid^=ui-]")]
        .filter((s) => [...s.querySelectorAll<HTMLElement>("*")].some((el) => el.getBoundingClientRect().right > s.getBoundingClientRect().right + 8))
        .map((s) => s.dataset.testid),
    }));
    expect(overflow.page).toBeLessThanOrEqual(0);
    expect(overflow.wide).toEqual([]);

    // 애니메이션 도중이 아닌 완성된 모습을 찍는다 (동작 줄이기 = 끝난 모양 그대로)
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.screenshot({ path: `e2e/screenshots/ui-${info.project.name}.png`, fullPage: true });
  });

  test("Pretendard가 적용된다", async ({ page }) => {
    const ok = await page.evaluate(async () => {
      await document.fonts.load("400 15px pretendard");
      return [...document.fonts].some((f) => /pretendard/i.test(f.family) && f.status === "loaded");
    });
    expect(ok).toBe(true);
  });

  test("토스트·바텀 시트·사이드 패널이 열리고 ESC로 닫힌다", async ({ page }, info) => {
    await page.getByRole("button", { name: "토스트 띄우기" }).click();
    await expect(page.getByRole("status")).toContainText("공지를 삭제했어요");
    await page.screenshot({ path: `e2e/screenshots/ui-${info.project.name}-toast.png` });

    await page.getByRole("button", { name: "바텀 시트 열기" }).click();
    const sheet = page.getByRole("dialog", { name: "메모" });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `e2e/screenshots/ui-${info.project.name}-sheet.png` });
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await page.getByRole("button", { name: "사이드 패널 열기" }).click();
    await expect(page.getByRole("dialog", { name: "메모" })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `e2e/screenshots/ui-${info.project.name}-panel.png` });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("완료를 체크하면 줄이 그어진다", async ({ page }) => {
    const box = page.getByRole("checkbox", { name: "PRD 문서 질문게시판에 제출하기 완료" });
    await box.check();
    await expect(page.getByText("PRD 문서 질문게시판에 제출하기", { exact: true })).toHaveCSS("text-decoration-line", "line-through");
  });

  test("동작 줄이기를 켜면 애니메이션이 꺼진다", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const names = await page.evaluate(() => [
      getComputedStyle(document.querySelector(".marker")!).animationName,
      getComputedStyle(document.querySelector("svg.animate-mascot")!).animationName,
    ]);
    expect(names).toEqual(["none", "none"]);
  });
});
