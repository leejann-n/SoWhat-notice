import { expect, test, type Page } from "@playwright/test";
import type { Notice } from "../lib/core/types";

// 처음 온 사람용 소개 화면 (D52). 빌드한 앱으로 돌린다. 이 파일만 "소개를 거치지 않은 새 브라우저"(쿠키 없음)로 시작한다.
test.use({ storageState: { cookies: [], origins: [] } });

const APP = "http://localhost:3000";
const cookieNames = async (page: Page) => (await page.context().cookies()).map((c) => c.name);

const notice: Notice = {
  id: "n1", title: "특강 안내", rawText: "원문", noticeDate: "2026-12-09", items: [],
  createdAt: "2026-12-08T01:00:00.000Z", updatedAt: "2026-12-08T01:00:00.000Z", source: "text",
};

test("처음 온 사람은 홈에서 소개 화면으로 간다: h1이 서버 HTML에 이미 들어 있다", async ({ page, request }) => {
  const raw = await request.get("/welcome");
  expect(await raw.text()).toContain("긴 공지, 쭉이가 해야 할 것만 뽑아 줘요"); // 자바스크립트 없이도 있는 글자
  const res = await request.get("/", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toContain("/welcome");
  await page.goto("/");
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { level: 1, name: "긴 공지, 쭉이가 해야 할 것만 뽑아 줘요" })).toBeVisible();
  await expect(page.getByRole("link", { name: "예시로 바로 해 보기" })).toBeVisible();
  await expect(page.getByRole("link", { name: "내 공지 추가하기" })).toBeVisible();
});

test("두 줄 로고(SoWhat? / 그래서 뭐 해?)가 하나의 라벨로 읽히고, h1은 한 줄 소개 하나뿐이다. 시연 원문에는 날짜가 없다", async ({ page }) => {
  await page.goto("/welcome");
  const logo = page.getByRole("img", { name: "SoWhat? 그래서 뭐 해?" });
  await expect(logo).toBeVisible();
  await expect(logo.locator("mark")).toHaveText("What?");
  await expect(page.getByRole("heading")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("긴 공지, 쭉이가 해야 할 것만 뽑아 줘요");
  const demo = await page.getByRole("img", { name: /마감, 할 일, 놓치면, 금지/ }).textContent();
  expect(demo).toContain("금요일 19시까지");
  expect(demo).not.toMatch(/\d+월\s*\d+일/);
});

test("375px: 로고·쭉이·h1·시연·두 버튼·로그인 링크가 스크롤 없이 한 화면에 들어온다", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/welcome");
  for (const target of [
    page.getByRole("img", { name: "SoWhat? 그래서 뭐 해?" }),
    page.getByRole("img", { name: "쭉이" }),
    page.getByRole("heading", { level: 1 }),
    page.getByRole("link", { name: "내 공지 추가하기" }),
    page.getByRole("button", { name: "이미 쓰고 있어요 · 로그인" }),
  ]) {
    const box = (await target.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(812);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  }
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(812);
});

test("'이미 쓰고 있어요 · 로그인'을 누르면 기존 로그인 창이 열린다(두 버튼 아래의 작은 글자)", async ({ page }) => {
  await page.goto("/welcome");
  const login = page.getByRole("button", { name: "이미 쓰고 있어요 · 로그인" });
  const second = await page.getByRole("link", { name: "내 공지 추가하기" }).boundingBox();
  const box = await login.boundingBox();
  expect(box!.y).toBeGreaterThan(second!.y + second!.height - 1);
  await login.click();
  await expect(page.getByRole("dialog", { name: "어디서든 이어서 보려면" })).toBeVisible();
});

test("sw_seen 쿠키가 있으면 홈이 그대로 열린다", async ({ page, context }) => {
  await context.addCookies([{ name: "sw_seen", value: "1", url: APP }]);
  await page.goto("/");
  await expect(page).toHaveURL(/localhost:3000\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("긴 공지는 쭉이한테 맡기고");
});

test("로그인 쿠키(sb-<ref>-auth-token, 조각 .0 포함)가 있으면 소개를 한 번도 거치지 않는다", async ({ page, context, request }) => {
  for (const name of ["sb-localhost-auth-token", "sb-localhost-auth-token.0"]) {
    const res = await request.get("/", { headers: { cookie: `${name}=x` }, maxRedirects: 0 });
    expect(res.status(), name).toBe(200);
  }
  await context.addCookies([{ name: "sb-localhost-auth-token.0", value: "x", url: APP }]);
  await page.goto("/");
  await expect(page).toHaveURL(/localhost:3000\/$/);
  expect(await cookieNames(page)).not.toContain("sw_seen"); // 소개 화면을 지나지 않았다
});

test("이미 공지를 추가해 본 적이 있으면(쿠키는 아직 없음) 소개가 보였다가 홈으로 돌아가고 sw_seen이 심긴다", async ({ page }) => {
  await page.addInitScript((data) => {
    if (sessionStorage.getItem("e2e:seeded")) return;
    sessionStorage.setItem("e2e:seeded", "1");
    localStorage.setItem("sowhat:v1:notices", JSON.stringify(data));
  }, [notice]);
  await page.goto("/");
  await expect(page).toHaveURL(/localhost:3000\/$/);
  await expect.poll(() => cookieNames(page)).toContain("sw_seen");
  await page.goto("/"); // 다음부터는 소개로 가지 않는다
  await expect(page).toHaveURL(/localhost:3000\/$/);
});

test("다시 보기(D56): 홈 빈 상태의 링크로 소개가 열리고, 쓰던 사람(저장된 공지·sw_seen)도 홈으로 돌려보내지 않는다", async ({ page, context }) => {
  await context.addCookies([{ name: "sw_seen", value: "1", url: APP }]);
  await page.goto("/");
  await page.getByRole("link", { name: "처음이라면 · 30초 소개 보기" }).click();
  await expect(page).toHaveURL(/\/welcome\?tour=1$/);
  await expect(page.getByRole("heading", { level: 1, name: "긴 공지, 쭉이가 해야 할 것만 뽑아 줘요" })).toBeVisible();
  await page.waitForTimeout(1200); // 돌려보내는 동작이 있다면 이 안에 일어난다
  await expect(page).toHaveURL(/\/welcome\?tour=1$/);
  await page.getByRole("link", { name: "내 공지 추가하기" }).click(); // 두 버튼은 그대로 동작한다
  await expect(page).toHaveURL(/\/new$/);
});

test("다시 보기(D56): 저장된 공지가 있는 사람도 바닥글의 '서비스 소개'로 소개를 볼 수 있다", async ({ page, context }) => {
  await context.addCookies([{ name: "sw_seen", value: "1", url: APP }]);
  await page.addInitScript((data) => {
    if (sessionStorage.getItem("e2e:seeded")) return;
    sessionStorage.setItem("e2e:seeded", "1");
    localStorage.setItem("sowhat:v1:notices", JSON.stringify(data));
  }, [notice]);
  await page.goto("/");
  await page.getByRole("link", { name: "서비스 소개" }).click();
  await expect(page).toHaveURL(/\/welcome\?tour=1$/);
  await page.waitForTimeout(1200);
  await expect(page).toHaveURL(/\/welcome\?tour=1$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("긴 공지, 쭉이가 해야 할 것만 뽑아 줘요");
  await page.getByRole("button", { name: "이미 쓰고 있어요 · 로그인" }).click(); // 로그인 링크도 그대로 동작한다
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("[예시로 바로 해 보기]는 예시가 채워진 새 공지로, [내 공지 추가하기]는 빈 새 공지로 간다. 둘 다 sw_seen을 심는다", async ({ page }) => {
  await page.goto("/welcome");
  await page.getByRole("link", { name: "예시로 바로 해 보기" }).click();
  await expect(page).toHaveURL(/\/new\?example=b$/);
  expect(await cookieNames(page)).toContain("sw_seen");
  await page.context().clearCookies();
  await page.goto("/welcome");
  await page.getByRole("link", { name: "내 공지 추가하기" }).click();
  await expect(page).toHaveURL(/\/new$/);
  expect(await cookieNames(page)).toContain("sw_seen");
  await page.goto("/"); // 소개를 거친 뒤에는 홈이 열린다
  await expect(page).toHaveURL(/localhost:3000\/$/);
});

for (const size of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
  test(`${size.width}px: 가로 넘침이 없고 h1·시연·버튼이 첫 화면에 들어온다`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await page.goto("/welcome");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const h1 = await page.getByRole("heading", { level: 1 }).boundingBox();
    expect(h1!.y + h1!.height).toBeLessThan(size.height);
    expect(h1!.x).toBeGreaterThanOrEqual(0);
    expect(h1!.x + h1!.width).toBeLessThanOrEqual(size.width);
    const demo = await page.getByRole("img", { name: /마감, 할 일, 놓치면, 금지/ }).boundingBox();
    expect(demo!.x).toBeGreaterThanOrEqual(0);
    expect(demo!.x + demo!.width).toBeLessThanOrEqual(size.width);
    await page.waitForTimeout(4200); // 애니메이션이 끝난 마지막 장면
    await page.screenshot({ path: `e2e/screenshots/welcome-${size.width}-${info.project.name}.png`, fullPage: true });
    // 라임(형광펜)은 한 화면 면적의 10% 이하: 칠한 면적을 합쳐 본다
    const limeRatio = await page.evaluate(() => {
      const total = window.innerWidth * window.innerHeight;
      const area = [...document.querySelectorAll(".welcome-paint")].reduce((sum, el) => {
        const r = el.getBoundingClientRect();
        return sum + r.width * r.height;
      }, 0);
      return area / total;
    });
    expect(limeRatio).toBeLessThanOrEqual(0.1);
  });
}

test("동작 줄이기: 애니메이션 없이 마지막 장면(카드 4장·형광펜 4개)만 바로 보인다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/welcome");
  await expect(page.locator(".welcome-card")).toHaveCount(4);
  const state = await page.evaluate(() => ({
    animations: document.getAnimations().filter((a) => (a as CSSAnimation).animationName?.startsWith("welcome-")).length,
    cardOpacity: [...document.querySelectorAll(".welcome-card")].map((el) => getComputedStyle(el).opacity),
    paintTransform: [...document.querySelectorAll(".welcome-paint")].map((el) => getComputedStyle(el).transform),
  }));
  expect(state.animations).toBe(0);
  expect(state.cardOpacity).toEqual(["1", "1", "1", "1"]);
  for (const transform of state.paintTransform) expect(transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)").toBe(true);
});

test("동작 줄이기가 아니면 3~4초 동안 카드가 나오고 형광펜이 칠해진 뒤 마지막 장면에서 멈춘다", async ({ page }) => {
  await page.goto("/welcome");
  // 끝난 애니메이션은 목록에서 사라지므로 재생 중일 때 끝나는 시각(지연+길이)을 먼저 읽는다
  const ends = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => (a as CSSAnimation).animationName?.startsWith("welcome-"))
      .map((a) => Number(a.effect!.getComputedTiming().endTime)),
  );
  expect(ends).toHaveLength(8); // 카드 4 + 형광펜 4
  const total = Math.max(...ends) / 1000;
  expect(total).toBeGreaterThanOrEqual(3);
  expect(total).toBeLessThanOrEqual(4);
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().filter((a) => (a as CSSAnimation).animationName?.startsWith("welcome-")).length), { timeout: 6000 })
    .toBe(0);
  // 끝난 뒤에도 마지막 장면(카드·형광펜이 보이는 상태)에서 그대로 멈춰 있다
  const last = await page.evaluate(() => ({
    cards: [...document.querySelectorAll(".welcome-card")].map((el) => getComputedStyle(el).opacity),
    paints: [...document.querySelectorAll(".welcome-paint")].map((el) => getComputedStyle(el).transform),
  }));
  expect(last.cards).toEqual(["1", "1", "1", "1"]);
  for (const transform of last.paints) expect(transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)").toBe(true);
});
