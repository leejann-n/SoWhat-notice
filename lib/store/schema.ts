// 저장 데이터 형식 검사 (FR-24). 모양만 보고, 길이 제한은 입력 쪽에서 다룬다.
import { z } from "zod";
import type { Item, Notice } from "@/lib/core/types";

const itemSchema: z.ZodType<Item> = z.object({
  id: z.string(),
  type: z.enum(["deadline", "todo", "risk", "dont"]),
  text: z.string(),
  detail: z.string().optional(),
  due: z.object({ date: z.string(), time: z.string().optional(), raw: z.string() }).optional(),
  evidence: z.object({ quote: z.string(), start: z.number(), end: z.number() }).nullable(),
  needsReview: z.boolean(),
  reviewReasons: z.array(
    z.enum([
      "low_confidence",
      "evidence_not_found",
      "date_invalid",
      "date_ambiguous",
      "truncated",
      "type_corrected",
    ]),
  ),
  origin: z.enum(["ai", "user"]),
  done: z.boolean(),
  calendarEventId: z.string().optional(),
  memo: z.object({
    links: z.array(z.object({ url: z.string(), label: z.string() })),
    facts: z.array(z.object({ label: z.string(), value: z.string() })),
    note: z.string().optional(),
  }),
});

export const noticeSchema: z.ZodType<Notice> = z.object({
  id: z.string(),
  title: z.string(),
  rawText: z.string(),
  noticeDate: z.string(),
  items: z.array(itemSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
  source: z.enum(["text", "image", "pdf", "docx"]),
  shareId: z.string().optional(),
  shareExpiresAt: z.string().optional(),
});
