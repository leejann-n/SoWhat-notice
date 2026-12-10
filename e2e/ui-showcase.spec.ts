import { expect, test } from "@playwright/test";

// 프로젝트 이름은 showcase-desktop·showcase-mobile. 파일 이름은 ui-desktop.png처럼 유지한다
const view = (info: { project: { name: string } }) => info.project.name.replace("showcase-", "");

const SECTIONS = [
  "colors", "type", "button", "stamp", "itemcard", "notecard", "progress", "mascot", "skeleton", "overlay",
];

test.describe("/dev/ui 쇼케이스", () => {
  test.beforeEach(async ({ page }) => {
    // 개발 서버는 load 이벤트가 늦을 때가 있어 DOM이 준비되면 시작하고, 요소는 expect가 기다린다
    await page.goto("/dev/ui", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("ui-overlay")).toBeVisible();
    // 서버가 그린 화면은 보여도 React가 아직 이벤트를 연결하지 않았을 수 있다(개발 서버는 느리다).
    // 그 사이에 누른 클릭은 사라지므로 버튼에 React 속성이 붙을 때까지 기다린다
    await page.waitForFunction(() =>
      [...document.querySelectorAll("button")].every((b) => Object.keys(b).some((k) => k.startsWith("__reactProps"))),
    );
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
    await page.screenshot({ path: `e2e/screenshots/ui-${view(info)}.png`, fullPage: true });
  });

  test("showTypeLabel=false 카드는 라벨을 숨기고 낭독용 글자만 둔다", async ({ page }) => {
    const grouped = page.getByTestId("ui-itemcard-grouped");
    await expect(grouped).toBeVisible();
    // 보이는 라벨은 그룹 제목의 4개뿐이다(카드 안에는 없다)
    await expect(grouped.locator("article [data-type]")).toHaveCount(0);
    await expect(grouped.locator("article .sr-only")).toHaveCount(4);
    // 같은 카드를 기본값(true)으로 그린 위쪽에는 보이는 라벨이 있다
    await expect(page.getByTestId("ui-itemcard").locator("article [data-type]").first()).toBeVisible();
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
    await page.screenshot({ path: `e2e/screenshots/ui-${view(info)}-toast.png` });

    await page.getByRole("button", { name: "바텀 시트 열기" }).click();
    const sheet = page.getByRole("dialog", { name: "메모" });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `e2e/screenshots/ui-${view(info)}-sheet.png` });
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await page.getByRole("button", { name: "사이드 패널 열기" }).click();
    await expect(page.getByRole("dialog", { name: "메모" })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `e2e/screenshots/ui-${view(info)}-panel.png` });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("완료를 체크하면 줄이 그어진다", async ({ page }) => {
    const all = page.getByTestId("ui-itemcard");
    await all.getByRole("checkbox", { name: "PRD 문서 질문게시판에 제출하기 완료" }).first().check();
    await expect(all.getByText("PRD 문서 질문게시판에 제출하기", { exact: true }).first()).toHaveCSS(
      "text-decoration-line",
      "line-through",
    );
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
