import { expect, test, type Page } from "@playwright/test";
import type { AnalyzeEvent, AnalyzeResult } from "../lib/ai/protocol";

// 빌드한 앱으로 돌린다. /api/analyze는 모의하고 실제 AI는 부르지 않는다.

const result: AnalyzeResult = {
  rawText: "[공지] 12월 오프라인 특강 안내",
  title: "12월 오프라인 특강 안내",
  isNotice: true,
  items: [
    {
      id: "i1",
      type: "deadline",
      text: "구글폼으로 특강 신청하기",
      due: { date: "2026-12-09", time: "23:00", raw: "오늘 밤 11시" },
      evidence: { quote: "구글폼", start: 0, end: 3 },
      needsReview: false,
      reviewReasons: [],
      origin: "ai",
      done: false,
      memo: { links: [], facts: [] },
    },
  ],
};

const ndjson = (events: AnalyzeEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";
const ok = ndjson([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result }]);

/** /api/analyze를 모의한다. delay 동안 분석 중 화면이 보인다 */
async function mockAnalyze(page: Page, bodies: string[], delay = 0) {
  const requests: { body: string }[] = [];
  let n = 0;
  await page.route("**/api/analyze", async (route) => {
    requests.push({ body: route.request().postDataBuffer()?.toString("latin1") ?? "" });
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    await route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: bodies[Math.min(n++, bodies.length - 1)],
    });
  });
  return requests;
}

// Next가 페이지 이동을 알리는 role="alert"(route announcer)와 섞이지 않게 main 안만 본다
const alert = (page: Page) => page.locator('main [role="alert"]');

/** 애니메이션 도중이 아닌 완성된 모습을 찍는다 (동작 줄이기 = 끝난 모양 그대로) */
async function shot(page: Page, name: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.screenshot({ path: `e2e/screenshots/${name}.png`, fullPage: true });
  await page.emulateMedia({ reducedMotion: null });
}

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await page.goto("/new");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("쭉이에게 무엇을 던질까요?");
});

test("예시 공지 넣기 → 쭉 정리하기 → 분석 중 → 결과 화면으로 이동", async ({ page }, info) => {
  const requests = await mockAnalyze(page, [ok], 800);
  await shot(page, `new-input-${info.project.name}`);

  await expect(page.getByRole("textbox", { name: "공지 글" })).toBeFocused();
  await expect(page.getByRole("button", { name: /쭉 정리하기/ })).toBeDisabled();
  await page.getByRole("button", { name: "예시 공지 넣기" }).click();
  await expect(page.getByRole("textbox", { name: "공지 글" })).toHaveValue(/https:\/\/forms\.gle\/sowhat-demo/);
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();

  await expect(page.getByText("쭉이가 중요한 곳에 줄 치는 중…")).toBeVisible();
  await expect(page.getByRole("list", { name: "진행 단계" })).toBeVisible();
  await expect(page.getByRole("button", { name: "취소" })).toBeVisible();
  await shot(page, `new-analyzing-${info.project.name}`);

  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  expect(requests).toHaveLength(1);
  expect(requests[0].body).toContain("forms.gle/sowhat-demo");
  expect(requests[0].body).toMatch(/name="noticeDate"\r\n\r\n\d{4}-\d{2}-\d{2}/);
});

test("오류는 서버 문구 그대로 보이고, 입력은 남고, 다시 시도하면 이동한다", async ({ page }, info) => {
  const message = "공지가 길어서 한 번에 정리하지 못했어요. 나눠서 추가해 보세요";
  const failed = ndjson([{ stage: "read" }, { stage: "error", status: 422, code: "TOO_MANY_ITEMS", message }]);
  await mockAnalyze(page, [failed, ok]);

  const box = page.getByRole("textbox", { name: "공지 글" });
  await box.fill("내일까지 과제를 제출해 주세요. 늦으면 감점입니다. 문의는 조교에게 하세요.");
  await box.press("Control+Enter");

  await expect(alert(page)).toContainText(message);
  await expect(box).toHaveValue(/늦으면 감점/);
  await shot(page, `new-error-${info.project.name}`);

  await page.getByRole("button", { name: "다시 시도" }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
});

test("취소하면 입력 화면으로 돌아오고 내용이 그대로다", async ({ page }) => {
  await mockAnalyze(page, [ok], 3000);
  const box = page.getByRole("textbox", { name: "공지 글" });
  await box.fill("가".repeat(40));
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await page.getByRole("button", { name: "취소" }).click();
  await expect(box).toHaveValue("가".repeat(40));
  await expect(alert(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/new$/);
});

test("이미지: 3장까지 번호가 붙고 4장째는 거부하며, 실행하면 이동한다", async ({ page }, info) => {
  const requests = await mockAnalyze(page, [ok]);
  await page.getByRole("radio", { name: "이미지" }).click();
  const files = ["a", "b", "c", "d"].map((n) => ({ name: `${n}.png`, mimeType: "image/png", buffer: PNG }));
  await page.getByLabel(/이미지를 끌어다 놓거나/).setInputFiles(files.slice(0, 3));
  await expect(page.getByRole("img", { name: /번 이미지/ })).toHaveCount(3);
  await page.getByLabel(/이미지를 끌어다 놓거나/).setInputFiles(files[3]);
  await expect(page.getByText("최대 3장까지 올릴 수 있어요")).toBeVisible();
  await expect(page.getByRole("img", { name: /번 이미지/ })).toHaveCount(3);
  await shot(page, `new-images-${info.project.name}`);

  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  expect(requests[0].body.match(/name="images"/g)).toHaveLength(3);
});

test("PDF·Word 탭은 파일을 고르기 전에는 실행할 수 없다 (자세한 시나리오는 file.spec.ts)", async ({ page }) => {
  await page.getByRole("radio", { name: "PDF·Word" }).click();
  await expect(page.getByText(/PDF·Word 파일을 끌어다 놓거나/)).toBeVisible();
  await expect(page.getByRole("button", { name: /쭉 정리하기/ })).toBeDisabled();
});
