// 분석이 끝난 결과를 저장하기 전까지 잠시 들고 있는다 (STEP 6 → 결과 화면).
// 같은 탭 안에서 /notice/[임시 id]로 넘어가고, 새로고침해도 남도록 sessionStorage에도 둔다.
import { nanoid } from "nanoid";
import { z } from "zod";
import type { AnalyzeResult } from "@/lib/ai/protocol";

export interface PendingNotice {
  result: AnalyzeResult;
  noticeDate: string;
  source: "text" | "image" | "pdf" | "docx";
  /** 미리 저장한 예시 결과라서 "예시 결과예요"를 보여 준다 (FR-23) */
  example?: boolean;
}

const KEY = (id: string) => `sowhat:pending:${id}`;
const memory = new Map<string, PendingNotice>();

const shape = z.object({
  result: z.object({ rawText: z.string(), title: z.string(), items: z.array(z.unknown()), isNotice: z.boolean() }),
  noticeDate: z.string(),
  source: z.enum(["text", "image", "pdf", "docx"]),
  example: z.boolean().optional(),
});

export function savePending(pending: PendingNotice): string {
  const id = nanoid(10);
  memory.set(id, pending);
  try {
    sessionStorage.setItem(KEY(id), JSON.stringify(pending));
  } catch {
    // 저장 공간이 없어도 이 탭의 메모리에는 남는다
  }
  return id;
}

export function loadPending(id: string): PendingNotice | null {
  const cached = memory.get(id);
  if (cached) return cached;
  try {
    const raw = sessionStorage.getItem(KEY(id));
    if (!raw) return null;
    const parsed = shape.safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as PendingNotice) : null;
  } catch {
    return null;
  }
}
