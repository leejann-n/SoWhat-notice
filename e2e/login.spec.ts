import { expect, test } from "@playwright/test";

// 로그인 (FR-25, 7.8). 실제 Supabase 없이 요청을 가로채 시험한다. 구글·메일 서버에는 닿지 않는다.
test("[로그인] → 모달: 구글이 맨 위, 로그인 없이 둘러보기로 닫으면 원래 화면", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "로그인" }).click();

  const dialog = page.getByRole("dialog", { name: "어디서든 이어서 보려면" });
  await expect(dialog).toBeVisible();
  const buttons = dialog.getByRole("button");
  await expect(buttons.nth(0)).toContainText("구글로 계속하기");
  await expect(dialog.getByRole("button", { name: /이메일로 계속하기/ })).toBeVisible();

  await dialog.getByRole("button", { name: "로그인 없이 둘러보기" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/$/);
});

test("구글로 계속하기는 캘린더 권한 없이 구글 로그인 주소로 이동한다", async ({ page }) => {
  let authorizeUrl = "";
  await page.route("**/auth/v1/authorize**", (route) => {
    authorizeUrl = route.request().url();
    return route.fulfill({ status: 200, contentType: "text/html", body: "<p>구글 로그인 화면(모의)</p>" });
  });
  await page.goto("/ask");
  await page.getByRole("button", { name: "로그인" }).click();
  await page.getByRole("button", { name: /구글로 계속하기/ }).click();

  await expect.poll(() => authorizeUrl).not.toBe("");
  const url = new URL(authorizeUrl);
  expect(url.searchParams.get("provider")).toBe("google");
  expect(url.searchParams.get("redirect_to")).toContain("/auth/callback?next=%2Fask");
  expect(authorizeUrl).not.toMatch(/calendar/i);
});

test("이메일 매직 링크를 보내면 안내가 나온다", async ({ page }) => {
  let sent: { email?: string } = {};
  await page.route("**/auth/v1/otp**", (route) => {
    sent = route.request().postDataJSON() as { email?: string };
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "로그인" }).click();
  await page.getByRole("button", { name: /이메일로 계속하기/ }).click();
  await page.getByLabel("이메일").fill("kim@example.com");
  await page.getByRole("button", { name: "로그인 링크 받기" }).click();

  await expect(page.getByText("메일을 보냈어요")).toBeVisible();
  expect(sent.email).toBe("kim@example.com");
});

test("만료된 링크로 돌아오면 안내와 함께 이메일 입력이 열리고 주소가 정리된다", async ({ page }) => {
  await page.goto("/?login=expired");
  await expect(page.getByText("링크가 만료됐어요. 다시 보내 드릴까요?")).toBeVisible();
  await expect(page.getByLabel("이메일")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("/auth/callback: 구글 로그인을 취소하면 원래 화면으로 돌아오고 안내만 보인다", async ({ page }) => {
  await page.goto("/auth/callback?error=access_denied&next=%2Fask");
  await expect(page).toHaveURL(/\/ask$/);
  await expect(page.getByText("로그인을 취소했어요. 저장한 공지는 그대로예요")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("설정 탭: 비로그인이면 안내와 로그인 버튼, 탈퇴 버튼은 없다", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "설정" })).toBeVisible();
  await expect(page.getByText(/로그인하지 않았어요/)).toBeVisible();
  await expect(page.getByRole("button", { name: "회원 탈퇴" })).toHaveCount(0);
});

test("설정의 캘린더 구독: 비로그인이면 링크 대신 로그인 모달이 열린다 (FR-31)", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "캘린더 구독" })).toBeVisible();
  await expect(page.getByRole("link", { name: "애플 캘린더에 추가" })).toHaveCount(0);
  await page.getByRole("button", { name: "로그인하고 링크 만들기" }).click();
  await expect(page.getByRole("dialog", { name: "어디서든 이어서 보려면" })).toBeVisible();
});

test("구독 피드 주소: 모르는 토큰은 404 (FR-31)", async ({ request }) => {
  const res = await request.get(`/cal/${"z".repeat(32)}.ics`);
  expect([404, 503]).toContain(res.status());
  expect(await res.text()).not.toContain("BEGIN:VEVENT");
});
