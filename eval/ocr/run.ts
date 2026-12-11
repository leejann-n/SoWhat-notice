// npm run eval:ocr — FR-06 글자 읽기 정확도 측정 (실제 AI 호출, 비용 발생: 이미지 5장)
// 앱이 쓰는 경로 그대로: 브라우저의 resizeImage(긴 변 2,000px 이하·흰 바탕·JPEG 0.85)를 sharp로 같게 흉내 내고,
// 서버의 transcribe()(TRANSCRIBE_PROMPT) → normalizeText()를 부른다. 채점 규칙은 docs/EVAL.md에 결과 전에 고정했다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { transcribe } from "@/lib/ai/client";
import { nowKey } from "@/lib/core/dates";
import { normalizeText } from "@/lib/core/normalize";
import { diffSpan, scoreOcr, summarizeOcr, type FileScore } from "./score";

const IDS = ["16", "17", "18", "19", "20"];
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

async function asBrowserSends(path: string): Promise<{ data: string; mediaType: "image/jpeg" }> {
  const buf = await sharp(path)
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 85 })
    .toBuffer();
  return { data: buf.toString("base64"), mediaType: "image/jpeg" };
}

async function read(id: string): Promise<{ text: string; retried: boolean }> {
  const image = await asBrowserSends(join("eval/notices", `${id}.png`));
  const call = async () => normalizeText(await transcribe([image], AbortSignal.timeout(60_000)));
  try {
    return { text: await call(), retried: false };
  } catch {
    return { text: await call(), retried: true }; // 서버의 withRetry처럼 한 번만 다시
  }
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  if (!process.env.ANTHROPIC_API_KEY) throw new Error(".env.local에 ANTHROPIC_API_KEY가 없어요");
  const keys = JSON.parse(readFileSync("eval/ocr/keys.json", "utf8")) as Record<string, string[]>;
  const model = process.env.ANTHROPIC_MODEL ?? "(기본값)";

  const scores: FileScore[] = [];
  const records: { id: string; ocr: string; retried: boolean }[] = [];
  for (const id of IDS) {
    const { text, retried } = await read(id);
    records.push({ id, ocr: text, retried });
    scores.push(scoreOcr(id, readFileSync(`eval/ocr/${id}.txt`, "utf8"), text, keys[id] ?? []));
    console.log(`${id}.png 읽음${retried ? " (재시도 1회)" : ""}`);
  }

  console.log("\n| 파일 | 정답 글자 | 편집 거리 | 정확도 | 핵심 정보 |\n|---|---|---|---|---|");
  for (const s of scores) console.log(`| ${s.id}.png | ${s.chars} | ${s.distance} | ${pct(s.accuracy)} | ${s.keys.filter((k) => k.ok).length}/${s.keys.length} |`);
  const total = summarizeOcr(scores);
  console.log(`| **전체** | ${total.chars} | ${total.distance} | **${pct(total.accuracy)}** | ${total.keysOk}/${total.keysTotal} |`);

  console.log("\n핵심 정보 불일치:");
  for (const s of scores) for (const k of s.keys.filter((x) => !x.ok)) console.log(`- ${s.id}: ${k.key}`);
  console.log("\n틀린 곳 예시(정규화 후, 앞뒤 6자 포함):");
  for (const r of records) {
    const d = diffSpan(readFileSync(`eval/ocr/${r.id}.txt`, "utf8"), r.ocr);
    if (d) console.log(`- ${r.id}: 정답 «${d.truth}» / 읽음 «${d.ocr}»`);
  }

  mkdirSync("eval/results", { recursive: true });
  const file = join("eval/results", `ocr-${nowKey(new Date()).replace(" ", "-").replace(":", "")}-${model}.json`);
  writeFileSync(file, JSON.stringify({ model, total, scores, records }, null, 2));
  console.log(`\n저장: ${file}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
