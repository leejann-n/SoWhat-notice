import { expect, test } from "@playwright/test";

// 다른 앱의 [공유]로 보낸 글 (D57). 공유 링크(share.spec.ts)와 다른 기능이다. 빌드한 앱으로 돌린다.
const shared = "금요일 19시까지 특강 신청을 마쳐 주세요. 준비물은 신분증입니다.";

test("/new?text=…로 열면 입력칸에 채워지고, 자동 분석 없이, 주소창에서 내용이 지워진다", async ({ page }) => {
  const analyze: string[] = [];
  page.on("request", (r) => r.url().includes("/api/analyze") && analyze.push(r.url()));
  await page.goto("/new?" + new URLSearchParams({ title: "특강 안내", text: shared, url: "https://example.com/a" }));
  await expect(page.getByRole("textbox", { name: "공지 글" })).toHaveValue(`특강 안내\n${shared}\nhttps://example.com/a`);
  await expect(page.getByText("공유로 받은 내용이에요")).toBeVisible();
  await expect(page).toHaveURL(/\/new$/); // 쿼리가 사라졌다
  await page.waitForTimeout(800);
  expect(analyze).toEqual([]); // [쭉 정리하기]를 누르기 전에는 분석하지 않는다
  await page.reload(); // 새로고침해도 공유 내용이 다시 채워지지 않는다
  await expect(page.getByRole("textbox", { name: "공지 글" })).toHaveValue("");
  await expect(page.getByText("공유로 받은 내용이에요")).toHaveCount(0);
});

test("링크만 오면 안내를 보여 주고 입력칸은 비어 있다", async ({ page }) => {
  await page.goto("/new?url=" + encodeURIComponent("https://example.com/a"));
  await expect(page.getByText(/링크만 받았어요/)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "공지 글" })).toHaveValue("");
  await expect(page).toHaveURL(/\/new$/);
});

test("manifest에 share_target(GET /new, text·title·url)이 있고 파일 공유는 없다", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.share_target).toEqual({ action: "/new", method: "GET", params: { title: "title", text: "text", url: "url" } });
});
