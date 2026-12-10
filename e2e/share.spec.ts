import { expect, test, type Page, type TestInfo } from "@playwright/test";

// 공유 링크 (FR-32). 빌드한 앱 + 가짜 Supabase(e2e/fake-supabase.mjs)로 돌린다.
// 시크릿(비로그인) 창 = 새 브라우저 컨텍스트로 연다. 소유자 쪽 [공유] 버튼은 실제 로그인이 필요해 컴포넌트 테스트가 맡는다.
const FAKE = "http://localhost:54399";
const VALID = "e2e-valid-share-00001";
const EXPIRED = "e2e-expired-share-001";
const STOPPABLE = "e2e-stoppable-share-1";
const GONE = "사라졌거나 잘못된 링크예요";
const isMobile = (info: TestInfo) => info.project.name === "mobile";

test.beforeEach(async ({ request }) => {
  await request.get(`${FAKE}/__reset`);
});

async function toSource(page: Page, info: TestInfo) {
  if (isMobile(info)) await page.getByRole("radio", { name: "원문" }).click();
}
async function toCards(page: Page, info: TestInfo) {
  if (isMobile(info)) await page.getByRole("radio", { name: /^할 일/ }).click();
}

test("시크릿 창에서 공유 링크를 열면 같은 원문과 카드가 읽기 전용으로 보인다", async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  const response = await page.goto(`/s/${VALID}`);
  expect(response?.status()).toBe(200);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("공유 특강 안내");
  await expect(page.getByText(/읽기 전용 · 20일 뒤에 사라져요/)).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  await toSource(page, info);
  await expect(page.getByTestId("source-text")).toContainText("12월 10일 19시까지 특강 신청서를 내 주세요.");
  await expect(page.getByTestId("source-text")).toContainText("준비물은 학생증이에요.");

  await toCards(page, info);
  for (const text of ["특강 신청서 내기", "학생증 챙기기", "늦으면 참여가 어려워요"]) {
    await expect(page.getByRole("button", { name: text })).toBeVisible();
  }
  // 다른 사람의 항목·내 메모는 보이지 않는다
  await expect(page.getByText("다른 사람의 항목")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("비밀 메모");

  // 읽기 전용: 체크할 수 없고 완료 표시도 없다(원래 완료였던 항목도 해제로 보인다)
  const boxes = page.getByRole("checkbox");
  await expect(boxes).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    await expect(boxes.nth(i)).toBeDisabled();
    await expect(boxes.nth(i)).not.toBeChecked();
  }
  await expect(page.getByRole("button", { name: /수정|삭제|저장/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "내 목록에 담기" })).toBeVisible();
  await context.close();
});

test("[내 목록에 담기]: 비로그인(게스트)도 내 목록에 복사본이 생긴다", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto(`/s/${VALID}`);
  await page.getByRole("button", { name: "내 목록에 담기" }).click();
  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(page.getByText("공유 특강 안내").first()).toBeVisible();
  await context.close();
});

test("만료·없는 링크·형식이 틀린 링크는 모두 '사라졌거나 잘못된 링크예요'", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  for (const id of [EXPIRED, "e2e-no-such-share-0001x", "short", "n-private"]) {
    const response = await page.goto(`/s/${id}`);
    expect(response?.status()).toBe(404);
    await expect(page.getByText(GONE)).toBeVisible();
  }
  await context.close();
});

test("공유를 멈추면 같은 링크가 바로 열리지 않는다", async ({ browser, baseURL, request }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto(`/s/${STOPPABLE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("공유 특강 안내");

  await request.get(`${FAKE}/__stop/${STOPPABLE}`); // [공유 중지]가 DB에서 하는 일
  await page.reload();
  await expect(page.getByText(GONE)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "공유 특강 안내" })).toHaveCount(0); // 이제 404 화면에도 h1(안내 문구)이 있다
  await context.close();
});

test("주인이 자기 공유 링크를 열면 [내 목록에 담기] 대신 '내 공지예요 · 열기'가 보인다", async ({ browser, baseURL, request }) => {
  const session = await (await request.get(`${FAKE}/__auth/session`)).json(); // 가짜 로그인: 공유된 공지의 주인
  const context = await browser.newContext({ baseURL });
  await context.addCookies([
    { name: "sb-localhost-auth-token", value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`, url: baseURL! },
  ]);
  const page = await context.newPage();
  await page.goto(`/s/${VALID}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("공유 특강 안내");
  await expect(page.getByRole("link", { name: "내 공지예요 · 열기" })).toHaveAttribute("href", "/notice/n-valid");
  await expect(page.getByRole("button", { name: "내 목록에 담기" })).toHaveCount(0);
  await context.close();

  // 같은 링크를 로그인 없이 열면 평소처럼 담기 버튼이 보인다(공지 id도 새어 나가지 않는다)
  const guest = await browser.newContext({ baseURL });
  const guestPage = await guest.newPage();
  await guestPage.goto(`/s/${VALID}`);
  await expect(guestPage.getByRole("button", { name: "내 목록에 담기" })).toBeVisible();
  expect(await guestPage.content()).not.toContain("n-valid");
  await guest.close();
});
