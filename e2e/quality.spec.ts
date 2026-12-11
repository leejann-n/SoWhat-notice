import { expect, test } from "@playwright/test";
import type { AnalyzeEvent } from "../lib/ai/protocol";
import { exampleB } from "./fixtures/results";

// 품질 점검 보완(QUALITY.md): 건너뛰기 링크, 한국어 404, 모달 포커스 가두기, 5,000자 초과 확인
const ndjson = (events: AnalyzeEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

test("건너뛰기 링크: 첫 Tab에 보이고 Enter로 본문에 포커스가 간다", async ({ page }) => {
  await page.goto("/privacy"); // 새 공지 화면은 입력란에 먼저 포커스가 가서 첫 Tab이 달라진다
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "본문으로 건너뛰기" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test("없는 주소는 한국어 404와 [홈으로]를 보여 준다", async ({ page }) => {
  const response = await page.goto("/없는-페이지");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "페이지를 찾지 못했어요" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("This page could not be found");
  await page.getByRole("link", { name: "홈으로" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("모달: 열면 첫 버튼, Tab은 창 안에서만, Esc로 닫으면 연 버튼으로 돌아온다", async ({ page }) => {
  await page.route("**/api/analyze", (route) =>
    route.fulfill({ status: 200, contentType: "application/x-ndjson; charset=utf-8", body: ndjson([{ stage: "done", result: exampleB() }]) }),
  );
  await page.goto("/new?example=b");
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\//);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);

  const opener = page.getByRole("button", { name: "모든 데이터 지우기" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("5,000자를 넘기면 자르지 않고 먼저 알리고, 확인하면 앞 5,000자만 보낸다", async ({ page }) => {
  let sentLength = -1;
  await page.route("**/api/analyze", async (route) => {
    const body = route.request().postData() ?? "";
    const match = body.match(/name="text"\r\n\r\n([\s\S]*?)\r\n--/);
    sentLength = match ? match[1].length : -2;
    await route.fulfill({ status: 200, contentType: "application/x-ndjson; charset=utf-8", body: ndjson([{ stage: "done", result: exampleB() }]) });
  });
  await page.goto("/new");
  const box = page.getByRole("textbox", { name: "공지 글" });
  await box.fill("가".repeat(5200));
  await expect(page.getByText("5,200 / 5,000자")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "나머지 200자는 빠져요" })).toBeVisible();
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("5,000자까지만 읽어요. 나머지 200자는 빠져요");
  await dialog.getByRole("button", { name: "이대로 정리하기" }).click();
  await expect(page).toHaveURL(/\/notice\//);
  expect(sentLength).toBe(5000);
});
