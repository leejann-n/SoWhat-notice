// AI 응답(PRD 12장 ③ 단계) 형식 검사.
// 길이·개수 제한은 거절하지 않고 lib/core 후처리에서 자른다(FR-07).
import { z } from "zod";

const memoSchema = z.object({
  links: z.array(z.object({ url: z.string(), label: z.string() })).default([]),
  // raw: 날짜·시각 값일 때의 원문 표현 (D8)
  facts: z
    .array(z.object({ label: z.string(), value: z.string(), raw: z.string().nullish() }))
    .default([]),
});

export const aiItemSchema = z.object({
  type: z.enum(["deadline", "todo", "risk", "dont"]),
  text: z.string().min(1),
  detail: z.string().nullish(),
  due_raw: z.string().nullish(),
  due_date: z.string().nullish(),
  due_time: z.string().nullish(),
  quote: z.string(),
  confidence: z.enum(["high", "low"]),
  memo: memoSchema.default({ links: [], facts: [] }),
});

export const aiResultSchema = z.object({
  is_notice: z.boolean(),
  title: z.string(),
  items: z.array(aiItemSchema),
});

export type AiItem = z.infer<typeof aiItemSchema>;
export type AiResult = z.infer<typeof aiResultSchema>;
