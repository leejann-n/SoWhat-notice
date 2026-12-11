import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { AnalyzeEvent, AnalyzeResult } from "../lib/ai/protocol";
import { exampleB } from "./fixtures/results";

// v1.0 전체 흐름. 빌드한 앱으로 돌리고 /api/analyze는 모의한다(실제 AI 호출 없음).
const NOW = "2026-12-09T13:00:00+09:00";
const isMobile = (info: TestInfo) => info.project.name === "mobile";
const ndjson = (events: AnalyzeEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

async function mockAnalyze(page: Page, result: AnalyzeResult) {
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: ndjson([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result }]),
    }),
  );
}

const card = (page: Page, id: string) => page.locator(`li[data-item-id="${id}"]`);
const clickCard = (page: Page, id: string, text: string) => card(page, id).getByText(text).click();
const memoOf = (page: Page, info: TestInfo) =>
  isMobile(info)
    ? page.getByRole("dialog", { name: "할 일 메모" })
    : page.getByRole("complementary", { name: "할 일 메모" });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.emulateMedia({ reducedMotion: "reduce" }); // 시계를 고정하면 분석 단계 대기가 끝나지 않는다
});

test("전체 흐름: 빈 상태 → 예시 체험 → 하이라이트 → 캘린더 → 메모 → 저장 → 목록·달력 → 완료 체크 → 초기화", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await mockAnalyze(page, exampleB());

  // 빈 상태 → 예시 체험
  await page.goto("/");
  await expect(page.getByText("긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요")).toBeVisible();
  await page.getByRole("button", { name: "예시 공지로 체험하기" }).click();
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  if (isMobile(info)) await page.getByRole("radio", { name: /^할 일/ }).click();

  // 하이라이트: 카드를 누르면 원문 근거가 강조된다
  const memo = memoOf(page, info);
  await clickCard(page, "b-apply", "특강 신청 (구글폼)");
  await expect(memo).toBeVisible();
  if (isMobile(info)) await memo.getByRole("button", { name: "원문에서 보기" }).click();
  const flash = page.locator("mark[data-flash='true']").first();
  await expect(flash).toBeInViewport();

  // 캘린더(FR-29): 메모의 [📅 캘린더] 메뉴에서 구글 링크와 .ics
  if (isMobile(info)) {
    await page.getByRole("radio", { name: /^할 일/ }).click();
    await clickCard(page, "b-apply", "특강 신청 (구글폼)");
  }
  await memo.getByRole("button", { name: "캘린더" }).click();
  const google = memo.getByRole("link", { name: "구글 캘린더" });
  const href = (await google.getAttribute("href")) ?? "";
  expect(href).toContain("https://calendar.google.com/calendar/render?action=TEMPLATE");
  expect(new URL(href).searchParams.get("text")).toBe("[마감] 특강 신청 (구글폼)");
  expect(new URL(href).searchParams.get("dates")).toBe("20261209T223000/20261209T230000");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    memo.getByRole("button", { name: /애플·삼성 캘린더/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("sowhat-b-apply.ics");
  const ics = await (await import("node:fs/promises")).readFile((await download.path())!, "utf8");
  expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
  expect(ics).toContain("DTSTART;TZID=Asia/Seoul:20261209T223000");

  // 메모
  await memo.getByRole("textbox", { name: "내 메모" }).fill("보조배터리도");
  await page.waitForTimeout(800);
  await (isMobile(info) ? page.keyboard.press("Escape") : memo.getByRole("button", { name: "메모 닫기" }).click());

  // 저장 → 홈
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("저장했어요")).toBeVisible();
  await expect(page.locator("[data-notice-id]").getByText("12월 오프라인 특강 안내")).toBeVisible();

  // 목록 → 달력
  await page.getByRole("radio", { name: /달력/ }).click();
  if (isMobile(info)) await page.getByRole("button", { name: "펼쳐서 한 달 보기" }).click();
  await expect(page.locator('[data-date="2026-12-09"]')).toBeVisible();
  await page.getByRole("radio", { name: /목록/ }).click();

  // 완료 체크
  const box = page.getByRole("checkbox", { name: "특강 신청 (구글폼) 완료" });
  await box.check();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "특강 신청 (구글폼) 완료" })).toBeChecked();

  // 초기화
  await page.getByRole("button", { name: "모든 데이터 지우기" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("지우기");
  await page.getByRole("dialog").getByRole("button", { name: "지우기" }).click();
  await expect(page.getByText("긴 공지는 쭉이한테 맡기고")).toBeVisible();
  await page.reload();
  await expect(page.getByText("긴 공지는 쭉이한테 맡기고")).toBeVisible();
});

test("키보드만으로 새 공지 → 결과 → 저장", async ({ page }) => {
  test.setTimeout(60_000);
  await mockAnalyze(page, exampleB());
  await page.goto("/new?example=b");
  await page.getByRole("textbox", { name: "공지 글" }).focus();
  await page.keyboard.press("Control+Enter");
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Tab만으로 [저장]에 닿는다
  const onSave = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el?.tagName === "BUTTON" && el.textContent?.trim() === "저장";
    });
  await page.locator("body").press("Tab");
  for (let i = 0; i < 80 && !(await onSave()); i++) await page.keyboard.press("Tab");
  expect(await onSave()).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("저장했어요")).toBeVisible();
});

test("360px: 홈·새 공지·결과가 가로로 넘치지 않고 아이콘 버튼에 이름이 있다", async ({ page }, info) => {
  test.skip(isMobile(info) === false, "좁은 화면 확인은 모바일 프로젝트에서 한 번만 돌린다");
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 360, height: 740 });
  await mockAnalyze(page, exampleB());

  const check = async (label: string) => {
    const result = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      unnamed: [...document.querySelectorAll("button, a[href], [role=button], input, textarea")]
        .filter((el) => {
          const name =
            el.getAttribute("aria-label") ||
            el.getAttribute("aria-labelledby") ||
            el.textContent?.trim() ||
            (el as HTMLInputElement).labels?.[0]?.textContent?.trim() ||
            el.getAttribute("title") ||
            el.getAttribute("placeholder");
          return !name;
        })
        .map((el) => el.outerHTML.slice(0, 120)),
    }));
    expect({ label, ...result }).toEqual({ label, overflow: 0, unnamed: [] });
  };

  await page.goto("/");
  await check("홈(빈 상태)");
  await page.goto("/new?example=b");
  await check("새 공지");
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await check("결과");
  await page.getByRole("radio", { name: "원문" }).click();
  await check("결과(원문)");
  await page.getByRole("radio", { name: /^할 일/ }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await check("홈(목록)");
  await page.getByRole("radio", { name: /달력/ }).click();
  await check("홈(달력)");
});
