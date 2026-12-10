// npm run eval:chat [-- --model <이름>] — 실제 AI를 호출한다(비용 발생).
// 서비스의 /api/chat을 그대로 불러서 도구 3회 제한, 검증, 재생성, 폴백이 같다.
// 평가 공지 01~15(텍스트)의 정답 항목을 "저장된 데이터"로 보낸다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";
import { POST } from "@/app/api/chat/route";
import type { ChatEvent } from "@/lib/chat/protocol";
import { describeToday, searchItems, type ChatAnswer, type ItemLite } from "@/lib/core/chat";
import { addDays } from "@/lib/core/calendar";
import { nowKey } from "@/lib/core/dates";
import { loadCases } from "../answers";
import { scoreAnswer, summarizeChat, type Expectation, type QuestionScore } from "./score";

const questionsSchema = z.object({
  reviewed: z.boolean(),
  questions: z.array(
    z.object({
      q: z.string(),
      kind: z.enum(["find", "range", "notFound", "offTopic"]),
      must: z.array(z.string()).default([]),
      also: z.array(z.string()).default([]),
      range: z.enum(["thisWeek", "untilDec20"]).optional(),
    }),
  ),
});

const noticeTitle = (raw: string) => raw.split("\n")[0].trim().slice(0, 40);

/** 정답 초안 항목 → 저장된 항목 요약. id는 {공지번호}-{순서} */
export function loadStore(evalDir: string) {
  const items: ItemLite[] = [];
  const notices: { id: string; rawText: string }[] = [];
  for (const c of loadCases(evalDir)) {
    if (!c.file.endsWith(".txt")) continue; // 이미지는 원문 글자가 없다
    const rawText = readFileSync(c.path, "utf8");
    notices.push({ id: c.id, rawText });
    c.answer.items.forEach((g, n) => {
      items.push({
        id: `${c.id}-${n}`,
        noticeId: c.id,
        noticeTitle: noticeTitle(rawText),
        type: g.type,
        text: g.text,
        ...(g.due_date && { due: { date: g.due_date, ...(g.due_time && { time: g.due_time }) } }),
        done: false,
        facts: [],
      });
    });
  }
  return { items, notices };
}

/** 오늘 기준 기간 질문의 정답. 꼭 들어갈 것 = 마감·할 일, 들어가도 되는 것 = 나머지 */
export function rangeExpectation(range: "thisWeek" | "untilDec20", items: ItemLite[], now: Date): Expectation {
  const today = describeToday(now);
  const params = range === "thisWeek" ? { from: today.weekStart, to: today.weekEnd } : { from: today.date, to: "2026-12-20" };
  const found = searchItems(items, params);
  const must = found.filter((i) => i.type === "deadline" || (range === "untilDec20" && i.type === "todo")).map((i) => i.id);
  const also = found.filter((i) => !must.includes(i.id)).map((i) => i.id);
  // 범위에 항목이 없을 때 참고로 붙일 수 있는 것: 범위 끝 다음 날부터 가장 가까운 마감 (D39)
  const [reference] = searchItems(items, { from: addDays(params.to, 1), types: ["deadline"] });
  return { kind: "range", must, also, ...(reference && { reference: reference.id }) };
}

async function ask(question: string, store: ReturnType<typeof loadStore>, ip: string): Promise<{ answer: ChatAnswer | null; error?: string }> {
  const info = console.info;
  console.info = () => {};
  try {
    const response = await POST(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({ question, history: [], items: store.items, notices: store.notices.slice(0, 3) }),
      }),
    );
    if (!response.ok) return { answer: null, error: `HTTP ${response.status}` };
    const lines = (await response.text()).trim().split("\n");
    const last = JSON.parse(lines[lines.length - 1]) as ChatEvent;
    if (last.stage === "done") return { answer: last.result };
    return { answer: null, error: last.stage === "error" ? last.code : "NO_RESULT" };
  } finally {
    console.info = info;
  }
}

export interface ChatEvalOptions {
  evalDir: string;
  model: string;
  outDir: string;
  now: Date;
  print: (line: string) => void;
}

export async function runChatEval({ evalDir, model, outDir, now, print }: ChatEvalOptions) {
  const previous = process.env.ANTHROPIC_MODEL;
  process.env.ANTHROPIC_MODEL = model;
  const spec = questionsSchema.parse(JSON.parse(readFileSync(join(evalDir, "chat", "questions.json"), "utf8")));
  if (!spec.reviewed) print("주의: 아직 검토하지 않은 정답 초안이에요");
  const store = loadStore(evalDir);
  const rows: { q: string; ms: number; answer: ChatAnswer | null; error?: string; score: QuestionScore }[] = [];
  try {
    let n = 0;
    for (const item of spec.questions) {
      const expectation: Expectation =
        item.kind === "range" && item.range
          ? rangeExpectation(item.range, store.items, now)
          : { kind: item.kind, must: item.must, also: item.also };
      const started = Date.now();
      const { answer, error } = await ask(item.q, store, `eval-chat-${++n}`);
      const ms = Date.now() - started;
      const score = scoreAnswer(expectation, answer);
      rows.push({ q: item.q, ms, answer, ...(error && { error }), score });
      print(`${String(n).padStart(2)} ${score.correct ? "O" : "X"} ${item.q} (${(ms / 1000).toFixed(1)}초)${error ? ` [${error}]` : ""}${score.reason ? ` — ${score.reason}` : ""}`);
    }
  } finally {
    if (previous === undefined) delete process.env.ANTHROPIC_MODEL;
    else process.env.ANTHROPIC_MODEL = previous;
  }
  const summary = summarizeChat(rows.map((r) => r.score));
  const stamp = nowKey(now).replace(" ", "-").replace(":", "");
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `chat-${stamp}-${model}.json`);
  writeFileSync(file, JSON.stringify({ model, ranAt: now.toISOString(), reviewed: spec.reviewed, summary, rows }, null, 2));
  print(`\n정답률 ${summary.correct}/${summary.total} (${(summary.accuracy * 100).toFixed(0)}%) · 근거 없는 답 ${summary.ungrounded}건\n저장: ${file}`);
  return { summary, rows };
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const { values } = parseArgs({ args: process.argv.slice(2), options: { model: { type: "string" } } });
  const model = values.model ?? process.env.ANTHROPIC_MODEL;
  if (!model) throw new Error("--model 또는 ANTHROPIC_MODEL이 필요해요");
  if (!process.env.ANTHROPIC_API_KEY) throw new Error(".env.local에 ANTHROPIC_API_KEY가 없어요");
  const evalDir = join(process.cwd(), "eval");
  await runChatEval({
    evalDir,
    model,
    outDir: join(evalDir, "results"),
    now: new Date(),
    print: (line) => process.stdout.write(`${line}\n`),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
    process.exitCode = 1;
  });
}
