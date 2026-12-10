import { expect, test } from "@playwright/test";
import type { AnalyzeEvent } from "../lib/ai/protocol";
import { exampleB } from "./fixtures/results";

// 핵심 흐름: 던지기 → 결과 → 체크 (→ 저장). 모든 브라우저 프로젝트(Chromium·모바일·WebKit)가 같이 돌린다.
// /api/analyze는 모의한다(실제 AI 호출 없음).
const ndjson = (events: AnalyzeEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

test("던지기 → 결과 → 완료 체크 → 저장", async ({ page }) => {
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: ndjson([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result: exampleB() }]),
    }),
  );
  await page.goto("/new?example=b");
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // 결과: 카드가 보이고, 첫 항목을 완료로 체크한다
  const boxes = page.getByRole("checkbox");
  await expect(boxes.first()).toBeVisible();
  const first = boxes.first();
  await expect(first).not.toBeChecked();
  await first.check();
  await expect(first).toBeChecked();

  // 저장하면 홈에 던진 공지가 보이고, 다시 열어도 체크가 남아 있다
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("던진 공지").first()).toBeVisible();
  await expect(page.getByText(/완료\s*1/).first()).toBeVisible();
});
