// FR-03 브라우저에서 PDF·Word를 읽는다. 파일은 서버로 보내지 않는다(Vercel 본문 4.5MB 제한, D48).
// 글자로 읽히면 글자를, 스캔본이면 쪽을 JPEG 이미지로 바꿔 기존 이미지 경로로 보낸다.
import { PDF_IMAGES_MAX_BYTES, TEXT_MIN } from "@/lib/ai/protocol";
import { encodeWithinBudget, type Attempt } from "./budget";
import { readDocx } from "./docx";
import {
  FILE_MAX_PAGES,
  FILE_MESSAGES,
  checkFile,
  decidePdf,
  limitText,
  pageTextFrom,
  type FileKind,
} from "./rules";

/** 화면에 message를 그대로 보여 주면 되는 실패 */
export class FileReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileReadError";
  }
}

export type FileReading =
  | { kind: "text"; source: FileKind; text: string; truncated: boolean; pages: number | null }
  /** 스캔 PDF. render()가 쪽마다 JPEG 파일을 만든다(합계 3.5MB 이내) */
  | { kind: "scan"; pages: number; render: () => Promise<File[]> };

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    // 번들러가 worker 파일을 함께 내보내도록 URL로 가리킨다
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  return pdfjs;
}

async function openPdf(data: ArrayBuffer) {
  const pdfjs = await loadPdfjs();
  try {
    // pdf.js가 버퍼를 worker로 넘겨 비우므로 복사본을 준다
    return await pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) }).promise;
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") {
      throw new FileReadError(FILE_MESSAGES.password);
    }
    throw new FileReadError(FILE_MESSAGES.broken);
  }
}

type PdfDoc = Awaited<ReturnType<typeof openPdf>>;

async function renderPages(doc: PdfDoc, { side, quality }: Attempt): Promise<Blob[]> {
  const blobs: Blob[] = [];
  for (let number = 1; number <= doc.numPages; number++) {
    const page = await doc.getPage(number);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: side / Math.max(base.width, base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const context = canvas.getContext("2d");
    if (!context) throw new FileReadError(FILE_MESSAGES.broken);
    // JPEG에는 투명이 없어서 흰 바탕을 깐다
    await page.render({ canvas, canvasContext: context, viewport, background: "white" }).promise;
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    page.cleanup();
    if (!blob) throw new FileReadError(FILE_MESSAGES.broken);
    blobs.push(blob);
  }
  return blobs;
}

async function readPdf(data: ArrayBuffer): Promise<FileReading> {
  const doc = await openPdf(data);
  try {
    if (doc.numPages > FILE_MAX_PAGES) throw new FileReadError(FILE_MESSAGES.pages);

    const plain: string[] = [];
    const linked: string[] = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const { items } = await page.getTextContent();
      const links = (await page.getAnnotations())
        .map((annotation: { url?: string }) => annotation.url)
        .filter((url: string | undefined): url is string => typeof url === "string");
      plain.push(pageTextFrom(items));
      linked.push(pageTextFrom(items, links));
      page.cleanup();
    }

    // 스캔 여부는 링크 주소를 빼고 센다. 링크 주소만 있는 스캔 쪽이 글자 쪽으로 보이지 않게
    const plan = decidePdf(plain);
    if (plan.mode === "error") throw new FileReadError(plan.message);
    if (plan.mode === "text") {
      return { kind: "text", source: "pdf", pages: doc.numPages, ...limitText(linked.join("\n\n")) };
    }
    return {
      kind: "scan",
      pages: plan.pages,
      render: async () => {
        const again = await openPdf(data);
        try {
          const blobs = await encodeWithinBudget((attempt) => renderPages(again, attempt), PDF_IMAGES_MAX_BYTES);
          if (!blobs) throw new FileReadError(FILE_MESSAGES.tooBig);
          return blobs.map((blob, index) => new File([blob], `page-${index + 1}.jpg`, { type: "image/jpeg" }));
        } finally {
          void again.loadingTask.destroy();
        }
      },
    };
  } finally {
    void doc.loadingTask.destroy();
  }
}

/** 파일 하나를 읽는다. 읽을 수 없으면 FileReadError(message를 그대로 보여 주면 된다) */
export async function readFile(file: File): Promise<FileReading> {
  const checked = checkFile(file);
  if (!checked.ok) throw new FileReadError(checked.message);
  const data = await file.arrayBuffer();

  if (checked.kind === "pdf") return readPdf(data);

  let text: string;
  try {
    text = await readDocx(data);
  } catch {
    throw new FileReadError(FILE_MESSAGES.broken);
  }
  const limited = limitText(text);
  if (limited.text.length < TEXT_MIN) throw new FileReadError(FILE_MESSAGES.empty);
  return { kind: "text", source: "docx", pages: null, ...limited };
}
