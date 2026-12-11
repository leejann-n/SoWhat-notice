import { expect, test, type Page } from "@playwright/test";
import type { AnalyzeEvent, AnalyzeResult } from "../lib/ai/protocol";
import type { ChatEvent } from "../lib/chat/protocol";
import { exampleB } from "./fixtures/results";

// 쭉이에게 묻기(FR-36·37). 빌드한 앱으로 돌리고 /api/analyze·/api/chat은 모의한다(실제 AI 호출 없음).
const NOW = "2026-12-09T13:00:00+09:00";
const ndjson = (events: (AnalyzeEvent | ChatEvent)[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

async function mockAnalyze(page: Page, result: AnalyzeResult) {
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: ndjson([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result }]),
    }),
  );
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("공지가 없으면 빈 상태를 보여 주고, 탭으로 오갈 수 있다", async ({ page }) => {
  await page.goto("/ask");
  await expect(page.getByText("아직 추가한 공지가 없어요")).toBeVisible();
  await page.goto("/");
  await page.getByRole("link", { name: /묻기/ }).first().click();
  await expect(page).toHaveURL(/\/ask$/);
});

test("질문하면 AI 문장 옆에 저장된 항목 카드가 나오고, 대화는 저장되지 않는다", async ({ page }) => {
  test.setTimeout(60_000);
  await mockAnalyze(page, exampleB());
  await page.goto("/new?example=b");
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);

  // 모의 답: AI 문장은 틀린 시각을 말해도 카드는 저장된 데이터로 그려져야 한다
  let requestBody: { question: string; items: { id: string }[] } | null = null;
  await page.route("**/api/chat", async (route) => {
    requestBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: ndjson([
        { stage: "search" },
        { stage: "answer" },
        { stage: "done", result: { text: "특강 신청이 있어요.", item_ids: ["b-apply-not-real", ...(requestBody?.items.slice(0, 1).map((i) => i.id) ?? [])], citations: [] } },
      ]),
    });
  });

  await page.goto("/ask");
  await expect(page.getByRole("heading", { name: "이렇게 물어볼 수 있어요" })).toBeVisible();
  const input = page.getByRole("textbox", { name: "쭉이에게 질문" });
  await input.fill("특강 어디서 해?");
  await input.press("Enter");

  const log = page.getByRole("log", { name: "대화" });
  await expect(log.getByText("특강 신청이 있어요.")).toBeVisible();
  expect(requestBody).not.toBeNull();
  expect(requestBody!.question).toBe("특강 어디서 해?");
  await expect(log.getByRole("list", { name: "관련 할 일" }).getByRole("listitem")).toHaveCount(1);
  await expect(log.getByText(/출처 ·/)).toBeVisible();

  // 새로고침하면 대화는 사라진다 (서버·브라우저 어디에도 저장하지 않는다)
  await page.reload();
  await expect(page.getByRole("heading", { name: "이렇게 물어볼 수 있어요" })).toBeVisible();
  await expect(page.getByText("특강 신청이 있어요.")).toHaveCount(0);
});

test("호출 제한(429)이면 안내 문구를 보여 준다", async ({ page }) => {
  test.setTimeout(60_000);
  await mockAnalyze(page, exampleB());
  await page.goto("/new?example=b");
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.route("**/api/chat", (route) =>
    route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ code: "RATE_LIMITED", message: "오늘은 질문을 다 썼어요. 내일 다시 물어봐 주세요", retryAfter: 3600 }) }),
  );
  await page.goto("/ask");
  const input = page.getByRole("textbox", { name: "쭉이에게 질문" });
  await input.fill("뭐 해야 돼?");
  await input.press("Enter");
  await expect(page.getByText("오늘은 질문을 다 썼어요")).toBeVisible();
});
