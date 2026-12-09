// npm run eval [-- --model <이름>] — 실제 AI를 호출한다(비용 발생).
// 서비스의 /api/analyze를 그대로 불러서 글자 읽기 → 추출 → 후처리, 재시도, 45초 제한이 같다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { POST } from "@/app/api/analyze/route";
import type { AnalyzeErrorBody, AnalyzeEvent, AnalyzeResult } from "@/lib/ai/protocol";
import { nowKey } from "@/lib/core/dates";
import { loadCases, type EvalCase } from "./answers";
import { formatErrors, formatSummary, formatTable, type NoticeReport } from "./report";
import { scoreNotice, summarize } from "./score";

/** 키·권한·모델 이름 문제. 남은 공지도 똑같이 실패하므로 멈춘다 */
const FATAL_STATUS = [400, 401, 403, 404];

type Analysis = ({ ok: true; via?: string } & AnalyzeResult) | { ok: false; code: string; upstream?: number };

let calls = 0;

async function analyze(target: EvalCase): Promise<Analysis> {
  const form = new FormData();
  form.append("noticeDate", target.noticeDate);
  if (target.file.endsWith(".txt")) {
    form.append("text", readFileSync(target.path, "utf8"));
  } else {
    const bytes = new Uint8Array(readFileSync(target.path));
    form.append("images", new File([bytes], target.file, { type: "image/png" }));
  }

  // 라우트가 남기는 로그에서 AI 응답 상태를 읽고, 화면에는 찍지 않는다
  let upstream: number | undefined;
  let via: string | undefined;
  const info = console.info;
  console.info = (line: string) => {
    const entry = JSON.parse(line) as { upstream?: number; via?: string };
    upstream = entry.upstream;
    via = entry.via;
  };
  try {
    // IP를 호출마다 바꿔 서비스의 호출 제한에 걸리지 않게 한다
    const response = await POST(
      new Request("http://localhost/api/analyze", {
        method: "POST",
        headers: { "x-forwarded-for": `eval-${++calls}` },
        body: form,
      }),
    );
    if (!response.ok) {
      return { ok: false, code: ((await response.json()) as AnalyzeErrorBody).code };
    }
    const lines = (await response.text()).trim().split("\n");
    const last = JSON.parse(lines[lines.length - 1]) as AnalyzeEvent;
    if (last.stage === "done") return { ok: true, via, ...last.result };
    if (last.stage === "error") return { ok: false, code: last.code, upstream };
    return { ok: false, code: "NO_RESULT" };
  } finally {
    console.info = info;
  }
}

export function parseModel(args: string[], env: Record<string, string | undefined>): string {
  // "--" 없이 쓰면 npm이 옵션을 가져가서 기본 모델로 돌게 된다
  if (env.npm_config_model) {
    throw new Error("npm run eval -- --model <이름> 처럼 -- 뒤에 써 주세요");
  }
  const { values } = parseArgs({ args, options: { model: { type: "string" } } });
  const model = values.model ?? env.ANTHROPIC_MODEL;
  if (!model) throw new Error("--model 또는 ANTHROPIC_MODEL이 필요해요");
  return model;
}

interface RunOptions {
  cases: EvalCase[];
  model: string;
  outDir: string;
  now: Date;
  print: (line: string) => void;
}

export async function runEval({ cases, model, outDir, now, print }: RunOptions) {
  const previous = process.env.ANTHROPIC_MODEL;
  process.env.ANTHROPIC_MODEL = model;
  const unreviewed = cases.filter((c) => !c.answer.reviewed).map((c) => c.id);
  if (unreviewed.length) print(`주의: 아직 검토하지 않은 정답 ${unreviewed.length}건`);

  const notices: (NoticeReport & {
    via?: string;
    rawText?: string;
    items?: AnalyzeResult["items"];
  })[] = [];
  try {
    // 응답 시간을 재야 해서 하나씩 돌린다
    for (const target of cases) {
      const started = Date.now();
      const result = await analyze(target);
      const ms = Date.now() - started;
      if (!result.ok && result.upstream && FATAL_STATUS.includes(result.upstream)) {
        throw new Error(
          `AI가 ${result.upstream}로 거절했어요. API 키와 모델 이름(${model})을 확인해 주세요`,
        );
      }
      const score = scoreNotice(target.answer, result);
      notices.push({
        id: target.id,
        file: target.file,
        ms,
        score,
        ...(result.ok && { via: result.via, rawText: result.rawText, items: result.items }),
      });
      const path = result.ok && result.via && result.via !== "primary" ? ` [${result.via}]` : "";
      print(`${target.id} ${result.ok ? "완료" : result.code}${path} (${(ms / 1000).toFixed(1)}초)`);
    }
  } finally {
    if (previous === undefined) delete process.env.ANTHROPIC_MODEL;
    else process.env.ANTHROPIC_MODEL = previous;
  }

  const summary = summarize(notices);
  const stamp = nowKey(now).replace(" ", "-").replace(":", "");
  const name = `${stamp}-${model}.json`;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    join(outDir, name),
    JSON.stringify({ model, ranAt: now.toISOString(), unreviewed, summary, notices }, null, 2),
  );
  writeFileSync(
    join(outDir, "latest-errors.md"),
    formatErrors(`오류 정리 — ${stamp} · ${model}`, notices),
  );

  print(`\n${formatTable(notices)}\n\n${formatSummary(summary, notices)}`);
  print(`\n저장: ${join(outDir, name)}\n오류 목록: ${join(outDir, "latest-errors.md")}`);
  return { summary, notices };
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const model = parseModel(process.argv.slice(2), process.env);
  if (!process.env.ANTHROPIC_API_KEY) throw new Error(".env.local에 ANTHROPIC_API_KEY가 없어요");
  const evalDir = join(process.cwd(), "eval");
  await runEval({
    cases: loadCases(evalDir),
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
