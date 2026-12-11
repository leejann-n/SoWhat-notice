import { expect, test, type Page } from "@playwright/test";
import type { Notice } from "../lib/core/types";

// 홈 첫 화면 뼈대 (D58): 서버 HTML에 h1이 이미 있어서 JS를 기다리지 않고 LCP가 잡힌다. 빌드한 앱으로 돌린다.
const TITLE = "긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요";
const PLACEHOLDER = "오늘 할 일을 확인하고 있어요";

const notice: Notice = {
  id: "n1", title: "특강 안내", rawText: "원문", noticeDate: "2026-12-09",
  items: [{
    id: "i1", type: "deadline", text: "신청하기", due: { date: "2026-12-30", raw: "12월 30일" },
    evidence: null, needsReview: false, reviewReasons: [], origin: "ai", done: false, memo: { links: [], facts: [] },
  }],
  createdAt: "2026-12-08T01:00:00.000Z", updatedAt: "2026-12-08T01:00:00.000Z", source: "text",
};

const seed = (page: Page) =>
  page.addInitScript((data) => localStorage.setItem("sowhat:v1:notices", JSON.stringify(data)), [notice]);

/** 페이지가 쌓는 layout-shift 값의 합(사용자 입력 직후 제외) */
const trackCls = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) w.__cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
const cls = (page: Page) => page.evaluate(() => (window as unknown as { __cls: number }).__cls);

test("서버가 보내는 HTML에 h1이 이미 들어 있다(자바스크립트 없이 읽히는 글자)", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toMatch(new RegExp(`<h1[^>]*>${TITLE}</h1>`));
  expect(html).toContain('data-home-shell="empty"');
});

test.describe("자바스크립트가 꺼져 있어도", () => {
  test.use({ javaScriptEnabled: false });
  test("제목(h1)이 보인다", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
    await expect(page.getByText(PLACEHOLDER)).toBeHidden();
  });
});

test("공지가 있는 사람: 번들이 오기 전에도 빈 상태 문구 대신 '데이터 있음' 뼈대가 보인다", async ({ page }) => {
  await page.route("**/_next/static/chunks/**/*.js", (route) => route.abort()); // 하이드레이션 없이 서버 HTML + 인라인 스크립트만
  await seed(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-home", "data");
  await expect(page.getByRole("heading", { level: 1, name: PLACEHOLDER })).toBeVisible();
  await expect(page.getByText(TITLE)).toBeHidden();
});

test("공지가 없는 사람: 하이드레이션 뒤에도 제목이 같은 요소·같은 자리에 있고 레이아웃이 밀리지 않는다(CLS < 0.1)", async ({ page }) => {
  await trackCls(page);
  await page.goto("/");
  const h1 = page.getByRole("heading", { level: 1, name: TITLE });
  await expect(h1).toBeVisible();
  const before = await h1.boundingBox();
  await expect(page.locator('[data-home-shell="empty"]')).not.toHaveAttribute("data-loading", ""); // 불러오기 끝
  await page.waitForTimeout(500);
  expect(await h1.boundingBox()).toEqual(before);
  expect(await cls(page)).toBeLessThan(0.1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("sowhat:home"))).toBe("empty");
});

test("공지가 있는 사람: 진짜 인사로 바뀌고 뼈대는 사라지며 CLS < 0.1", async ({ page }) => {
  await trackCls(page);
  await seed(page);
  await page.goto("/");
  await expect(page.getByText("신청하기")).toBeVisible();
  await expect(page.locator("[data-home-shell]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByText(TITLE)).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(await cls(page)).toBeLessThan(0.1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("sowhat:home"))).toBe("data");
});

test("힌트가 어긋나도(마지막엔 공지가 있었는데 지금은 없음) 빈 상태가 숨지 않고 보인다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("sowhat:home", "data"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible(); // 불러온 뒤 loading 표시가 사라져 숨김 규칙이 풀린다
});
