// 정답 파일(eval/answers/{번호}.json)의 형식과 읽기
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

const itemType = z.enum(["deadline", "todo", "risk", "dont"]);

const goldItemSchema = z.strictObject({
  type: itemType,
  text: z.string().min(1),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  due_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  quote: z.string().min(1),
  /** 묶음 항목: 근거 범위 안에서 여러 개로 나뉘어 나와도 하나의 맞힘 */
  group: z.boolean().optional(),
  /** 묶음 범위가 길 때의 끝 표현. 범위는 quote 처음부터 quoteEnd 끝까지 */
  quoteEnd: z.string().min(1).optional(),
  /** 나와도 안 나와도 감점하지 않는다 */
  optional: z.boolean().optional(),
  /** needsReview가 떠야 맞힌 것으로 친다 */
  expectReview: z.boolean().optional(),
  /** type 말고도 맞다고 볼 유형 */
  altTypes: z.array(itemType).optional(),
});

const answerSchema = z.strictObject({
  noticeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isNotice: z.boolean(),
  /** 사람이 검토했는지 */
  reviewed: z.boolean(),
  items: z.array(goldItemSchema),
});

export type GoldItem = z.infer<typeof goldItemSchema>;
export type Answer = z.infer<typeof answerSchema>;

export interface EvalCase {
  id: string; // '01'
  file: string; // '01.txt' · '16.png'
  path: string;
  noticeDate: string;
  answer: Answer;
}

const metaSchema = z.record(z.string(), z.object({ file: z.string(), noticeDate: z.string() }));

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

/** evalDir = eval 폴더 */
export function loadCases(evalDir: string): EvalCase[] {
  const meta = metaSchema.parse(readJson(join(evalDir, "notices", "meta.json")));
  return Object.entries(meta)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, { file, noticeDate }]) => {
      const parsed = answerSchema.safeParse(readJson(join(evalDir, "answers", `${id}.json`)));
      if (!parsed.success) throw new Error(`answers/${id}.json: ${parsed.error.message}`);
      return {
        id,
        file,
        path: join(evalDir, "notices", file),
        noticeDate,
        answer: parsed.data,
      };
    });
}
