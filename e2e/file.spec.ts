import { expect, test, type Page } from "@playwright/test";
import type { AnalyzeEvent, AnalyzeResult } from "../lib/ai/protocol";
import { TEXT_PDF_LINK, TEXT_PDF_LINES, docxWithTable, scanPdf, textPdf } from "./fixtures/files";

// FR-03 PDF·Word 입력. 빌드한 앱(next build && next start)의 실제 브라우저에서
// pdf.js worker·mammoth·캔버스 렌더링이 도는지 본다. /api/analyze만 모의하고 AI는 부르지 않는다.

const result: AnalyzeResult = {
  rawText: "파일에서 읽은 공지",
  title: "프로젝트 문서 제출",
  isNotice: true,
  items: [],
};
const ndjson = (events: AnalyzeEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

async function mockAnalyze(page: Page) {
  const requests: { body: string; utf8: string; bytes: number }[] = [];
  await page.route("**/api/analyze", async (route) => {
    const buffer = route.request().postDataBuffer();
    requests.push({
      body: buffer?.toString("latin1") ?? "",
      utf8: buffer?.toString("utf8") ?? "",
      bytes: buffer?.length ?? 0,
    });
    await route.fulfill({
      status: 200,
      contentType: "application/x-ndjson; charset=utf-8",
      body: ndjson([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result }]),
    });
  });
  return requests;
}

/** 페이지 오류·콘솔 오류를 모은다. worker가 안 뜨면 여기에 남는다 */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

const submit = (page: Page) => page.getByRole("button", { name: /쭉 정리하기/ });
const input = (page: Page) => page.getByLabel("PDF·Word 파일 선택");
const pick = (page: Page, name: string, buffer: Buffer, mimeType = "application/octet-stream") =>
  input(page).setInputFiles({ name, mimeType, buffer });

test.beforeEach(async ({ page }) => {
  await page.goto("/new");
  await page.getByRole("radio", { name: "PDF·Word" }).click();
});

test("글자 PDF: 브라우저에서 글을 읽어 text로 보내고, 파일은 서버로 보내지 않는다", async ({ page }) => {
  const errors = watchErrors(page);
  // pdf.js는 worker를 못 띄우면 조용히 메인 스레드로 대신한다. 진짜 Worker가 떴는지를 본다 (빌드한 앱)
  const workers: string[] = [];
  page.on("worker", (worker) => workers.push(worker.url()));
  const requests = await mockAnalyze(page);
  await pick(page, "프로젝트 안내.pdf", textPdf(2), "application/pdf");

  const card = page.getByTestId("file-card");
  await expect(card).toContainText("프로젝트 안내.pdf");
  await expect(card).toContainText("2쪽 · 글자");

  await submit(page).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);

  const body = requests[0].body;
  expect(body).toContain('name="text"');
  for (const line of TEXT_PDF_LINES) expect(body).toContain(line);
  expect(body).toContain(TEXT_PDF_LINK); // 링크 주소도 글에 넣는다
  expect(body).not.toContain('name="images"');
  expect(body).not.toContain('name="file"');
  expect(body).not.toContain("%PDF"); // PDF 파일 자체는 보내지 않는다
  expect(workers.some((url) => /pdf\.worker/.test(url))).toBe(true);
  expect(errors).toEqual([]);
});

test("스캔 PDF 3쪽: 쪽을 JPEG로 그려 source=pdf 이미지로 보내고 3.5MB를 넘지 않는다", async ({ page }, info) => {
  const errors = watchErrors(page);
  const requests = await mockAnalyze(page);
  await pick(page, "스캔.pdf", scanPdf(3), "application/pdf");

  await expect(page.getByTestId("file-card")).toContainText("3쪽 · 스캔본이라 이미지로 읽어요");
  await submit(page).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);

  const { body, bytes } = requests[0];
  expect(body.match(/name="images"/g)).toHaveLength(3);
  expect(body.match(/Content-Type: image\/jpeg/g)).toHaveLength(3);
  expect(body).toMatch(/name="source"\r\n\r\npdf/);
  expect(body).not.toContain("%PDF");
  expect(bytes).toBeLessThanOrEqual(3.5 * 1024 * 1024 + 4096); // 쪽 이미지 합계 + 폼 머리글

  // 스캔본은 이미지로 읽은 글자라는 안내가 붙는다
  if (info.project.name === "mobile") await page.getByRole("radio", { name: "원문" }).click();
  await expect(page.getByText("이미지에서 읽은 글자예요")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Word: 표는 '칸 | 칸'으로 읽어 text로 보낸다", async ({ page }) => {
  const requests = await mockAnalyze(page);
  await pick(
    page,
    "제출 안내.docx",
    await docxWithTable(),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  await expect(page.getByTestId("file-card")).toContainText("제출 안내.docx");

  await submit(page).click();
  await expect(page).toHaveURL(/\/notice\/[\w-]{10}$/);
  const { utf8 } = requests[0];
  expect(utf8).toContain("12월 프로젝트 문서 제출 안내입니다.");
  expect(utf8).toContain("항목 | 마감 | 방법");
  expect(utf8).toContain("보고서 | 12월 9일 12:30 | 질문게시판");
  expect(utf8).toContain("문의는 단톡방에 남겨 주세요.");
});

test("스캔본이 6쪽이면 5쪽 안내가 뜨고 실행할 수 없다", async ({ page }) => {
  await pick(page, "스캔6.pdf", scanPdf(6), "application/pdf");
  await expect(page.getByText("스캔된 문서는 5쪽까지 읽을 수 있어요. 필요한 쪽만 저장해서 추가해 주세요")).toBeVisible();
  await expect(page.getByTestId("file-card")).toHaveCount(0);
  await expect(submit(page)).toBeDisabled();
});

test("글자 PDF가 11쪽이면 10쪽 안내", async ({ page }) => {
  await pick(page, "긴문서.pdf", textPdf(11), "application/pdf");
  await expect(page.getByText("10쪽까지 읽을 수 있어요. 필요한 쪽만 저장해서 올려 주세요")).toBeVisible();
  await expect(submit(page)).toBeDisabled();
});

test("지원하지 않는 형식과 10MB 초과는 이유를 알려 준다", async ({ page }) => {
  await pick(page, "공지.hwp", Buffer.from("x"));
  await expect(page.getByText("PDF나 .docx로 바꿔서 올려 주세요")).toBeVisible();

  await pick(page, "공지.doc", Buffer.from("x"));
  await expect(page.getByText("PDF나 .docx로 바꿔서 올려 주세요")).toBeVisible();

  await pick(page, "큰파일.pdf", Buffer.alloc(10 * 1024 * 1024 + 1), "application/pdf");
  await expect(page.getByText("파일은 10MB까지 올릴 수 있어요")).toBeVisible();
  await expect(submit(page)).toBeDisabled();
});

test("깨진 PDF는 읽지 못했다고 알린다", async ({ page }) => {
  await pick(page, "깨짐.pdf", Buffer.from("this is not a pdf"), "application/pdf");
  await expect(page.getByText("파일을 읽지 못했어요. 다른 파일로 다시 시도해 주세요")).toBeVisible();
  await expect(submit(page)).toBeDisabled();
});
