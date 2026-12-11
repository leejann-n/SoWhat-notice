// FR-03 PDF·Word 입력 규칙. 브라우저에서 파일을 읽기 전후의 판단만 모은 순수 함수다.
import { TEXT_MAX } from "@/lib/ai/protocol";

export const FILE_MAX_BYTES = 10 * 1024 * 1024;
export const FILE_MAX_PAGES = 10;
/** 스캔 PDF는 쪽마다 AI가 읽어서 45초 안에 끝내려면 5쪽까지다 (D48) */
export const SCAN_MAX_PAGES = 5;
export const SCAN_PAGE_MIN_CHARS = 30;

export const FILE_MESSAGES = {
  legacy: "PDF나 .docx로 바꿔서 올려 주세요",
  type: "PDF나 .docx 파일만 올릴 수 있어요",
  size: "파일은 10MB까지 올릴 수 있어요",
  pages: "10쪽까지 읽을 수 있어요. 필요한 쪽만 저장해서 올려 주세요",
  scanPages: "스캔된 문서는 5쪽까지 읽을 수 있어요. 필요한 쪽만 저장해서 추가해 주세요",
  password: "암호가 걸린 파일은 열 수 없어요",
  broken: "파일을 읽지 못했어요. 다른 파일로 다시 시도해 주세요",
  empty: "파일에서 글자를 찾지 못했어요. 텍스트로 붙여 넣어 주세요",
  tooBig: "쪽 이미지가 너무 커요. 쪽 수를 줄여서 추가해 주세요",
  truncated: "앞부분만 정리했어요",
} as const;

export type FileKind = "pdf" | "docx";

export type FileCheck = { ok: true; kind: FileKind } | { ok: false; message: string };

const LEGACY = new Set(["doc", "hwp", "hwpx"]);

export function checkFile(file: Pick<File, "name" | "size">): FileCheck {
  const extension = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
  if (LEGACY.has(extension)) return { ok: false, message: FILE_MESSAGES.legacy };
  if ((extension !== "pdf" && extension !== "docx") || file.size === 0) {
    return { ok: false, message: FILE_MESSAGES.type };
  }
  if (file.size > FILE_MAX_BYTES) return { ok: false, message: FILE_MESSAGES.size };
  return { ok: true, kind: extension };
}

/** 공백을 뺀 글자가 30자 미만인 쪽은 스캔본으로 본다 */
export function isScanPage(text: string): boolean {
  return text.replace(/\s/g, "").length < SCAN_PAGE_MIN_CHARS;
}

export type PdfPlan =
  | { mode: "text"; text: string }
  | { mode: "scan"; pages: number }
  | { mode: "error"; message: string };

/** 쪽별 글자로 읽는 방법을 정한다. 스캔 쪽이 하나라도 있으면 쪽 순서를 지키려고 전체를 이미지로 읽는다 */
export function decidePdf(pageTexts: string[]): PdfPlan {
  if (pageTexts.length === 0) return { mode: "error", message: FILE_MESSAGES.broken };
  if (pageTexts.length > FILE_MAX_PAGES) return { mode: "error", message: FILE_MESSAGES.pages };
  if (pageTexts.some(isScanPage)) {
    if (pageTexts.length > SCAN_MAX_PAGES) return { mode: "error", message: FILE_MESSAGES.scanPages };
    return { mode: "scan", pages: pageTexts.length };
  }
  return { mode: "text", text: pageTexts.join("\n\n") };
}

/** 분석은 앞 5,000자까지만 한다 (FR-03) */
export function limitText(text: string): { text: string; truncated: boolean } {
  const trimmed = text.trim();
  return trimmed.length > TEXT_MAX
    ? { text: trimmed.slice(0, TEXT_MAX), truncated: true }
    : { text: trimmed, truncated: false };
}

/** pdf.js 글자 조각을 한 쪽의 글로 잇는다. 본문에 없는 http(s) 링크 주소는 쪽 끝에 붙인다 */
export function pageTextFrom(items: readonly unknown[], links: readonly string[] = []): string {
  let text = "";
  for (const item of items) {
    if (!item || typeof item !== "object" || !("str" in item) || typeof item.str !== "string") continue;
    text += item.str;
    if ("hasEOL" in item && item.hasEOL) text += "\n";
  }
  text = text.trim();
  const extra = [...new Set(links)].filter((url) => /^https?:\/\//i.test(url) && !text.includes(url));
  return [text, ...extra].filter(Boolean).join("\n");
}
