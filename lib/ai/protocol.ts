// /api/analyze의 요청 제한·응답 형식. 서버와 화면이 함께 쓴다(서버 전용 코드를 넣지 않는다).
import type { Item } from "@/lib/core/types";

export const TEXT_MIN = 20;
export const TEXT_MAX = 5000;
export const IMAGE_MAX_COUNT = 3;
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];
/** 스캔 PDF의 쪽 이미지(source=pdf)는 5장까지, 합계 3.5MB 이내다. Vercel 본문 4.5MB 제한 아래로 둔다 (D48) */
export const PDF_IMAGE_MAX_COUNT = 5;
export const PDF_IMAGES_MAX_BYTES = 3.5 * 1024 * 1024;
export const PDF_SOURCE = "pdf";

/** code별 상태와 문구 (FR-05·06·12). 화면은 응답의 message를 그대로 보여 주면 된다 */
export const ANALYZE_ERRORS = {
  INVALID_INPUT: { status: 400, message: "입력한 내용을 확인해 주세요" },
  TOO_LARGE: { status: 413, message: "이미지는 장당 10MB까지 올릴 수 있어요" },
  NO_TEXT_FOUND: {
    status: 422,
    message: "글자를 찾지 못했어요. 더 선명한 캡처를 올리거나 텍스트로 붙여 넣어 주세요",
  },
  TOO_MANY_ITEMS: {
    status: 422,
    message: "공지가 길어서 한 번에 정리하지 못했어요. 나눠서 추가해 보세요",
  },
  TEXT_TOO_LONG: {
    status: 422,
    message: "이미지에 글자가 너무 많아요. 나눠서 캡처해 추가해 보세요",
  },
  RATE_LIMITED: { status: 429, message: "잠시 후 다시 시도해 주세요" },
  AI_FAILED: { status: 502, message: "AI가 잠시 응답하지 않아요. 다시 시도해 주세요" },
  AI_TIMEOUT: { status: 504, message: "시간이 너무 오래 걸렸어요. 공지를 나눠서 추가해 보세요" },
} as const;

export type AnalyzeErrorCode = keyof typeof ANALYZE_ERRORS;

/** 시작 전 오류의 응답 본문. 상태 코드는 HTTP 상태에 있다 */
export interface AnalyzeErrorBody {
  code: AnalyzeErrorCode;
  message: string;
  retryAfter?: number; // 초. RATE_LIMITED만
}

export interface AnalyzeResult {
  rawText: string;
  title: string;
  items: Item[];
  isNotice: boolean;
}

/** NDJSON 한 줄. 분석 중 오류는 HTTP 200 스트림의 마지막 줄로 온다 (D18) */
export type AnalyzeEvent =
  | { stage: "read" | "extract" | "verify" }
  | { stage: "done"; result: AnalyzeResult }
  | { stage: "error"; status: number; code: AnalyzeErrorCode; message: string };
