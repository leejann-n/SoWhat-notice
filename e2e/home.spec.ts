import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { AnalyzeEvent, AnalyzeResult } from "../lib/ai/protocol";
import type { Item, Notice } from "../lib/core/types";
import { exampleB } from "./fixtures/results";

// 빌드한 앱으로 돌린다. /api/analyze는 모의하고 실제 AI는 부르지 않는다.
// 날짜가 들어간 시험은 시계를 2026-12-09(수)로 고정한다.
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

function item(id: string, type: Item["type"], date?: string, time?: string): Item {
  return {
    id,
    type,
    text: id,
    ...(date && { due: { date, ...(time && { time }), raw: "" } }),
    evidence: null,
    needsReview: false,
    reviewReasons: [],
    origin: "ai",
    done: false,
    memo: { links: [], facts: [] },
  };
}

/** 새 브라우저에 공지를 미리 넣어 둔다. 탭 하나에 한 번만 넣어서, 지우거나 새로고침해도 다시 채우지 않는다 */
async function seed(page: Page, notices: Notice[]) {
  await page.addInitScript((data) => {
    if (sessionStorage.getItem("e2e:seeded")) return;
    sessionStorage.setItem("e2e:seeded", "1");
    localStorage.setItem("sowhat:v1:notices", JSON.stringify(data));
  }, notices);
}

const notice = (id: string, title: string, items: Item[]): Notice => ({
  id,
  title,
  rawText: "원문",
  noticeDate: "2026-12-09",
  items,
  createdAt: "2026-12-08T01:00:00.000Z",
  updatedAt: "2026-12-08T01:00:00.000Z",
  source: "text",
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test("새 브라우저: 빈 상태 → 예시 체험 → 결과 → 저장 → 홈에 카드가 보인다 (30초 이내)", async ({ page }) => {
  test.setTimeout(30_000);
  // 시계를 고정하면 분석 단계의 0.4초 대기가 끝나지 않으므로 동작 줄이기로 기다림 없이 진행한다
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockAnalyze(page, exampleB());

  await page.goto("/");
  await expect(page.getByText("긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요")).toBeVisible();
  await page.getByRole("button", { name: "예시 공지로 체험하기" }).click();

  await expect(page).toHaveURL(/\/new\?example=b$/);
  await expect(page.getByRole("textbox", { name: "공지 글" })).toHaveValue(/오프라인 특강/);
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();

  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("12월 오프라인 특강 안내");
  await page.getByRole("button", { name: "저장", exact: true }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("저장했어요")).toBeVisible(); // 홈에서도 토스트가 그대로 보인다
  await expect(page.getByRole("heading", { name: /던진 공지\s*1/ })).toBeVisible();
  await expect(page.locator("[data-notice-id]").getByText("12월 오프라인 특강 안내")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("오늘 끝낼 일이 1개 남았어요");
});

test("예시 분석이 실패하면 미리 저장한 결과를 '예시 결과예요'와 함께 보여 준다", async ({ page }) => {
  await page.route("**/api/analyze", (route) =>
    route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ code: "AI_FAILED", message: "AI가 잠시 응답하지 않아요" }) }),
  );
  await page.goto("/new?example=b");
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  await expect(page.getByRole("status").filter({ hasText: "예시 결과예요" })).toBeVisible();
  await expect(page.locator("li[data-item-id]")).toHaveCount(7);
});

test("달력: 12/9에 마감 2개, 12/10에 1개 → 칸에 표시되고 12/9를 누르면 2개 목록", async ({ page }, info) => {
  await seed(page, [
    notice("cal0000001", "과제 공지", [
      item("보고서 제출", "deadline", "2026-12-09", "12:30"),
      item("발표 자료", "deadline", "2026-12-09", "23:00"),
      item("퀴즈", "deadline", "2026-12-10", "19:00"),
      item("금지 사항", "dont"),
    ]),
  ]);
  await page.goto("/");
  await page.getByRole("radio", { name: /달력/ }).click();

  const mobile = isMobile(info);
  if (mobile) {
    // 모바일은 이번 주 한 줄로 시작하고, 펼치면 한 달
    await expect(page.locator("[data-date]")).toHaveCount(7);
    await page.getByRole("button", { name: "펼쳐서 한 달 보기" }).click();
    await expect(page.locator("[data-date]")).toHaveCount(35);
  }
  const mark = mobile ? "[data-dot]" : "[data-bar]";
  await expect(page.locator(`[data-date="2026-12-09"] ${mark}`)).toHaveCount(2);
  await expect(page.locator(`[data-date="2026-12-10"] ${mark}`)).toHaveCount(1);
  await expect(page.locator('[data-date="2026-12-09"]')).toHaveAttribute("aria-label", /오늘/);

  await page.locator('[data-date="2026-12-09"]').click();
  const day = page.getByRole("region", { name: "선택한 날의 마감" });
  await expect(day.getByRole("heading")).toHaveText("12월 9일 (수) · 오늘 마감 2");
  await expect(day.getByRole("article")).toHaveCount(2);

  // 다시 열면 마지막에 고른 보기(달력)가 기억돼 있다
  await page.reload();
  await expect(page.getByRole("radio", { name: /달력/ })).toBeChecked();
});

test("홈에서 완료 체크 → 새로고침 뒤에도 유지, 결과 화면에서도 체크돼 있다", async ({ page }) => {
  await seed(page, [
    notice("chk0000001", "과제 공지", [item("보고서 제출", "deadline", "2026-12-10", "12:30")]),
  ]);
  await page.goto("/");
  const box = page.getByRole("checkbox", { name: "보고서 제출 완료" });
  await box.check();
  await expect(box).toBeChecked();
  await expect(page.getByRole("group", { name: "완료율" })).toContainText("1 / 1");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("이번 주 다 끝냈어요");

  await page.reload();
  await expect(page.getByRole("checkbox", { name: "보고서 제출 완료" })).toBeChecked();

  await page.goto("/notice/chk0000001");
  await expect(page.getByRole("checkbox", { name: "보고서 제출 완료" })).toBeChecked();
});

test("공지 삭제 → 통합 목록에서 사라지고, 되돌리기로 돌아온다. 모든 데이터 지우기는 '지우기'를 입력해야 한다", async ({
  page,
}) => {
  await seed(page, [notice("del0000001", "삭제할 공지", [item("지울 일", "deadline", "2026-12-11")])]);
  await page.goto("/");
  await page.getByRole("button", { name: "삭제할 공지 메뉴" }).click();
  await page.getByRole("menuitem", { name: "삭제" }).click();
  await expect(page.getByRole("dialog")).toContainText("이 공지와 할 일 1개를 삭제할까요?");
  await page.getByRole("dialog").getByRole("button", { name: "삭제" }).click();
  await expect(page.getByText("긴 공지는 쭉이한테 맡기고")).toBeVisible();
  await page.getByRole("button", { name: "되돌리기" }).click();
  await expect(page.getByText("지울 일")).toBeVisible();

  await page.getByRole("button", { name: "모든 데이터 지우기" }).click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: "지우기" });
  await expect(confirm).toBeDisabled();
  await page.getByRole("dialog").getByRole("textbox").fill("지우기");
  await confirm.click();
  await expect(page.getByText("긴 공지는 쭉이한테 맡기고")).toBeVisible();
  await page.reload();
  await expect(page.getByText("긴 공지는 쭉이한테 맡기고")).toBeVisible();
});
