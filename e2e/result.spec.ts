import { expect, test, type Page, type TestInfo } from "@playwright/test";
import type { AnalyzeEvent, AnalyzeResult } from "../lib/ai/protocol";
import { exampleA, exampleB, longNotice } from "./fixtures/results";

// 빌드한 앱으로 돌린다. /api/analyze는 모의하고(D33: 분석 결과는 임시 결과로 받아 온다) 실제 AI는 부르지 않는다.

const ndjson = (events: AnalyzeEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";
const isMobile = (info: TestInfo) => info.project.name === "mobile";

/** 던지기 화면에서 글을 넣고 쭉 정리하기 → 결과 화면까지 간다 */
async function throwNotice(page: Page, result: AnalyzeResult) {
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: ndjson([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result }]),
    }),
  );
  await page.goto("/new");
  await page.getByRole("textbox", { name: "공지 글" }).fill(result.rawText.slice(0, 200).padEnd(20, "가"));
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

const mark = (page: Page, text: string) => page.locator("mark", { hasText: text });
const card = (page: Page, id: string) => page.locator(`li[data-item-id="${id}"]`);
/** 카드의 글자를 눌러 연다(사용자가 하는 방식) */
const clickCard = (page: Page, id: string, text: string) => card(page, id).getByText(text).click();
const memoOf = (page: Page, info: TestInfo) =>
  isMobile(info)
    ? page.getByRole("dialog", { name: "할 일 메모" })
    : page.getByRole("complementary", { name: "할 일 메모" });

async function toSourceTab(page: Page, info: TestInfo) {
  if (isMobile(info)) await page.getByRole("radio", { name: "원문" }).click();
}
async function toCardsTab(page: Page, info: TestInfo) {
  if (isMobile(info)) await page.getByRole("radio", { name: /^할 일/ }).click();
}

/** 애니메이션이 아닌 완성된 모습을 찍는다 */
async function shot(page: Page, name: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.screenshot({ path: `e2e/screenshots/${name}.png`, fullPage: false });
  await page.emulateMedia({ reducedMotion: null });
}

test("예시 A: 카드 7개가 마감 → 할 일 → 놓치면 → 금지 순서로 나오고 그룹 제목에 개수가 붙는다", async ({
  page,
}, info) => {
  await throwNotice(page, exampleA());
  await toCardsTab(page, info);

  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["마감1", "할 일4", "놓치면1", "금지1"]);
  await expect(page.locator("li[data-item-id]")).toHaveText([
    /PRD 문서 제출하기/,
    /제목 형식/,
    /개발자가 질문 없을 정도로/,
    /디자인·테마는/,
    /PPT 또는 PDF로/,
    /미제출 시/,
    /제출 이후 개발/,
  ]);
  await expect(page.locator("#source-title")).toHaveText(/^원문 · \d+\/\d+\(.\) 기준$/); // 모바일에서는 숨은 탭
  if (isMobile(info)) await expect(page.getByRole("radio", { name: "할 일 7" })).toBeChecked();
  await shot(page, `result-a-${info.project.name}`);
});

test("예시 A: '제목 형식' 카드 → 원문 근거가 화면 안에서 강조되고, 반대로 하이라이트 → 카드", async ({
  page,
}, info) => {
  await throwNotice(page, exampleA());
  await toCardsTab(page, info);
  const source = mark(page, "제목은");

  // 카드 → 원문
  await clickCard(page, "a-title", "제목 형식");
  if (isMobile(info)) {
    // 모바일은 메모 시트가 열리고, [원문에서 보기]로 원문 탭에 간다 (D36)
    const memo = memoOf(page, info);
    await expect(memo).toBeVisible();
    await memo.getByRole("button", { name: "원문에서 보기" }).click();
    await expect(memo).toBeHidden();
    await expect(page.getByRole("radio", { name: "원문" })).toBeChecked();
  } else {
    await expect(memoOf(page, info)).toBeVisible(); // 데스크톱은 원문 강조와 메모가 함께 보인다
  }
  await expect(source).toBeInViewport();
  await expect(source).toHaveAttribute("data-flash", "true");
  await expect(source).toHaveClass(/outline-ink/);
  // 1.5초 뒤 강조가 사라진다
  await expect(source).not.toHaveAttribute("data-flash", "true", { timeout: 4000 });

  // 하이라이트 → 카드 (메모는 열지 않는다)
  await page.keyboard.press("Escape");
  await toSourceTab(page, info);
  await source.click();
  await toCardsTab(page, info); // 모바일은 카드 탭으로 자동 전환돼 있어야 한다
  if (isMobile(info)) await expect(page.getByRole("radio", { name: /^할 일/ })).toBeChecked();
  await expect(card(page, "a-title")).toBeInViewport();
  await expect(card(page, "a-title")).toHaveAttribute("data-flash", "true");
  await expect(card(page, "a-title")).toHaveClass(/ring-2/);
  await expect(memoOf(page, info)).toBeHidden();

  // 화면 전체(문서)는 스크롤되지 않는다: 헤더가 밀려 올라가면 안 된다
  const overflow = await page.evaluate(() => ({
    y: window.scrollY,
    extra: document.scrollingElement!.scrollHeight - window.innerHeight,
  }));
  expect(overflow).toEqual({ y: 0, extra: 0 });
});

test("예시 A: 유형별 형광펜 색이 칠해지고, 겹치지 않는 근거 7곳이 모두 하이라이트된다", async ({ page }) => {
  await throwNotice(page, exampleA());
  await expect(page.locator("mark[data-evidence]")).toHaveCount(7);
});

test("긴 원문: 카드를 누르면 원문이 스크롤돼 근거가 보이고, 하이라이트를 누르면 카드 목록이 스크롤된다", async ({
  page,
}, info) => {
  await throwNotice(page, longNotice());
  await toCardsTab(page, info);
  const source = mark(page, "계약서에 서명");

  await clickCard(page, "l-sign", "계약서 서명 제출");
  if (isMobile(info)) await memoOf(page, info).getByRole("button", { name: "원문에서 보기" }).click();
  await expect(source).toBeInViewport();
  const scrolled = await page.getByTestId("source-scroll").evaluate((el) => el.scrollTop);
  expect(scrolled).toBeGreaterThan(300);
  await expect(source).toHaveAttribute("data-flash", "true");

  await page.keyboard.press("Escape");
  await toSourceTab(page, info);
  await mark(page, "1번째 안내 문장입니다.").first().click();
  await toCardsTab(page, info);
  await expect(card(page, "l-first")).toBeInViewport();
});

test("예시 B: '특강 신청' 메모에 구글폼 링크 1개, '특강 참석' 메모에 장소·일시가 보인다", async ({ page }, info) => {
  await throwNotice(page, exampleB());
  await toCardsTab(page, info);
  await clickCard(page, "b-apply", "특강 신청 (구글폼)");

  const memo = memoOf(page, info);
  await expect(memo).toBeVisible();
  const links = memo.getByRole("link");
  await expect(links).toHaveCount(1);
  await expect(links).toHaveAttribute("href", "https://forms.gle/sowhat-demo");
  await expect(links).toHaveAttribute("target", "_blank");
  await expect(links).toHaveAttribute("rel", /noopener/);
  await expect(memo.locator("dt")).toHaveText(["일시", "신청 방법", "정원"]);
  await expect(memo.locator("dd")).toHaveText(["12/9(수) 23:00", "구글폼", "30석 선착순"]);
  await shot(page, `result-b-memo-${info.project.name}`);

  // "특강 참석" 메모: 링크는 없고 장소·일시가 있다
  await (isMobile(info) ? page.keyboard.press("Escape") : memo.getByRole("button", { name: "메모 닫기" }).click());
  await clickCard(page, "b-attend", "AI 서비스 기획 특강 참석");
  await expect(memo.getByRole("link")).toHaveCount(0);
  await expect(memo.getByRole("heading", { name: "링크" })).toHaveCount(0);
  await expect(memo.locator("dt")).toHaveText(["장소", "일시"]);
  await expect(memo.locator("dd")).toHaveText(["3층 세미나실", "12/10(목) 19:00"]);

  // 링크·정보가 없는 카드는 그 칸이 없다
  await (isMobile(info)
    ? page.keyboard.press("Escape")
    : memo.getByRole("button", { name: "메모 닫기" }).click());
  await clickCard(page, "b-bring", "노트북과 충전기 챙기기");
  await expect(memo.getByRole("heading", { name: "링크" })).toHaveCount(0);
  await expect(memo.getByRole("heading", { name: "핵심 정보" })).toHaveCount(0);
});

test("내 메모는 입력 0.5초 뒤 저장돼 다시 열어도 남는다 (저장된 공지)", async ({ page }, info) => {
  await throwNotice(page, exampleB());
  await toCardsTab(page, info);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("status")).toContainText("저장했어요");

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await toCardsTab(page, info);
  await clickCard(page, "b-bring", "노트북과 충전기 챙기기");
  await memoOf(page, info).getByRole("textbox", { name: "내 메모" }).fill("보조배터리도");
  await page.waitForTimeout(800);
  await page.reload();
  await toCardsTab(page, info);
  await clickCard(page, "b-bring", "노트북과 충전기 챙기기");
  await expect(memoOf(page, info).getByRole("textbox", { name: "내 메모" })).toHaveValue("보조배터리도");
});

test("저장하면 홈으로 가서 토스트가 보이고, 새로고침해도 공지가 남는다. 저장 전 뒤로 가기는 확인한다", async ({
  page,
}, info) => {
  await throwNotice(page, exampleA());
  const url = page.url();

  // 저장 전 뒤로 가기: 확인 창에서 취소하면 머문다
  const messages: string[] = [];
  page.once("dialog", (dialog) => {
    messages.push(dialog.message());
    void dialog.dismiss();
  });
  await page.goBack();
  await expect.poll(() => messages).toEqual(["저장하지 않고 나갈까요?"]);
  expect(page.url()).toBe(url);

  await toCardsTab(page, info);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("status")).toContainText("저장했어요");

  await page.goto(url);
  await expect(page.locator("li[data-item-id]")).toHaveCount(7);
  await page.reload();
  await expect(page.locator("li[data-item-id]")).toHaveCount(7);
});

test("이미지 입력은 원문 위에 안내를 보여 준다", async ({ page }, info) => {
  const result = { ...exampleA(), title: "이미지 공지" };
  await page.route("**/api/analyze", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: ndjson([{ stage: "done", result }]),
    }),
  );
  await page.goto("/new");
  await page.getByRole("radio", { name: "이미지" }).click();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await page
    .getByLabel(/이미지를 끌어다 놓거나/)
    .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: /쭉 정리하기/ }).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  await toSourceTab(page, info);
  await expect(page.getByText("이미지에서 읽은 글자예요")).toBeVisible();
});

test("확인 필요: 헤더 숫자를 누르면 첫 카드로 가고, 카드 라벨에서 이유를 보고 [맞아요]로 푼다", async ({
  page,
}, info) => {
  const result = exampleA();
  result.items[1] = { ...result.items[1], needsReview: true, reviewReasons: ["low_confidence"] };
  result.items[4] = { ...result.items[4], needsReview: true, reviewReasons: ["date_ambiguous"] };
  await throwNotice(page, result);
  await toCardsTab(page, info);

  const header = page.getByRole("button", { name: /^확인 필요 2$/ });
  await header.click();
  await expect(card(page, "a-title")).toHaveAttribute("data-flash", "true");
  await expect(card(page, "a-title").getByText("쭉이도 확실하지 않아요. 한 번 확인해 주세요")).toBeVisible();
  await card(page, "a-title").getByRole("button", { name: "맞아요" }).click();
  await expect(page.getByRole("button", { name: /^확인 필요 1$/ })).toBeVisible();

  await card(page, "a-risk").getByRole("button", { name: "확인 필요" }).click();
  await expect(card(page, "a-risk").getByText(/요일만 있어서/)).toBeVisible();
});

test("✎·✕: 넓은 화면은 올리거나 포커스할 때만 보이고 카드 높이를 늘리지 않는다, 좁은 화면은 메모 시트의 [수정]·[삭제]", async ({ page }, info) => {
  await throwNotice(page, exampleB());
  await toCardsTab(page, info);
  const bring = card(page, "b-bring");
  const edit = bring.getByRole("button", { name: /수정$/ });
  const editBox = edit.locator(".."); // 투명도는 버튼 묶음에 걸려 있다

  if (!isMobile(info)) {
    // 평소에는 숨고, 올리면 보이고, 키보드로 카드 안에 들어와도 보인다
    await page.mouse.move(640, 790); // 앞선 클릭으로 마우스가 카드 위에 남아 있지 않게
    await expect(editBox).toHaveCSS("opacity", "0");
    await bring.hover();
    await expect(editBox).toHaveCSS("opacity", "1");
    await page.mouse.move(5, 400);
    await expect(editBox).toHaveCSS("opacity", "0");
    await bring.getByRole("checkbox").focus();
    await page.keyboard.press("Tab"); // 문장 버튼
    await page.keyboard.press("Tab"); // ✎
    await expect(edit).toBeFocused();
    await expect(editBox).toHaveCSS("opacity", "1");
    // 버튼이 없을 때(문장 줄 28 + 안쪽 여백 28 + 테두리 2 = 58)와 같은 높이
    const box = await bring.locator("article").boundingBox();
    expect(box!.height).toBeLessThanOrEqual(60);
    await shot(page, `result-card-height-${info.project.name}`);
    return;
  }

  // 모바일: 카드에는 ✎·✕가 없다
  await expect(edit).toHaveCount(0);
  await expect(bring.getByRole("button", { name: /삭제$/ })).toHaveCount(0);
  const box = await bring.locator("article").boundingBox();
  expect(box!.height).toBeLessThanOrEqual(60);

  // 시트 아래 [수정] → 시트가 닫히고 카드 안 편집 폼
  await clickCard(page, "b-bring", "노트북과 충전기 챙기기");
  const sheet = memoOf(page, info);
  await sheet.getByRole("button", { name: "수정" }).click();
  await expect(sheet).toBeHidden();
  const text = page.getByRole("textbox", { name: "문장" });
  await text.fill("보조배터리 챙기기");
  await page.getByRole("button", { name: "확인", exact: true }).click();
  await expect(card(page, "b-bring")).toContainText("보조배터리 챙기기");

  // [삭제] → 카드가 사라지고 되돌리기 토스트
  await clickCard(page, "b-bring", "보조배터리 챙기기");
  await memoOf(page, info).getByRole("button", { name: "삭제" }).click();
  await expect(card(page, "b-bring")).toHaveCount(0);
  await page.getByRole("button", { name: "되돌리기" }).click();
  await expect(card(page, "b-bring")).toContainText("보조배터리 챙기기");
  await shot(page, `result-sheet-actions-${info.project.name}`);
});
