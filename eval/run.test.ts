// @vitest-environment node
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXAMPLE_NOTICE, EXAMPLE_OUTPUT } from "@/lib/ai/prompt";
import type { EvalCase } from "./answers";
import { parseModel, runEval } from "./run";

const create = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const { default: Real } = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  class Mock {
    static APIConnectionTimeoutError = Real.APIConnectionTimeoutError;
    static APIError = Real.APIError;
    messages = { create };
  }
  return { default: Mock };
});

const extracted = {
  stop_reason: "tool_use",
  content: [{ type: "tool_use", id: "t", name: "save_items", input: EXAMPLE_OUTPUT }],
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "eval-"));
  create.mockReset();
  vi.stubEnv("ANTHROPIC_MODEL", "claude-sonnet-5-5");
});
afterEach(() => vi.unstubAllEnvs());

function textCase(id: string, path: string): EvalCase {
  return {
    id,
    file: `${id}.txt`,
    path,
    noticeDate: "2026-12-09",
    answer: {
      noticeDate: "2026-12-09",
      isNotice: true,
      reviewed: false,
      items: [
        { type: "dont", text: "제출 이후 개발 시작하지 않기", quote: "제출 이후 개발을 시작하지 않습니다." },
      ],
    },
  };
}

async function writeNotice(id: string) {
  const { writeFileSync } = await import("node:fs");
  const path = join(dir, `${id}.txt`);
  writeFileSync(path, EXAMPLE_NOTICE, "utf8");
  return textCase(id, path);
}

const run = (cases: EvalCase[], log: string[] = []) =>
  runEval({
    cases,
    model: "claude-haiku-5-5",
    outDir: dir,
    now: new Date("2026-12-09T05:07:00Z"),
    print: (line) => log.push(line),
  });

describe("runEval", () => {
  it("지정한 모델로 분석해 결과와 오류 목록을 저장한다", async () => {
    create.mockResolvedValue(extracted);
    const log: string[] = [];
    await run([await writeNotice("01"), await writeNotice("02")], log);

    expect(create.mock.calls[0][0].model).toBe("claude-haiku-5-5");
    expect(readdirSync(dir)).toContain("2026-12-09-1407-claude-haiku-5-5.json");
    const saved = JSON.parse(
      readFileSync(join(dir, "2026-12-09-1407-claude-haiku-5-5.json"), "utf8"),
    );
    expect(saved.summary).toMatchObject({ recall: 1, isNoticeAccuracy: 1 });
    expect(saved.unreviewed).toEqual(["01", "02"]);
    expect(saved.notices[0].items).toHaveLength(7);
    expect(readFileSync(join(dir, "latest-errors.md"), "utf8")).toContain("틀린 항목");
    expect(log.join("\n")).toContain("재현율");
  });

  it("20건을 넘겨도 서비스의 호출 제한에 걸리지 않는다", async () => {
    create.mockResolvedValue(extracted);
    const notice = await writeNotice("01");
    const result = await run(Array.from({ length: 21 }, () => notice));
    expect(result.notices.filter((n) => n.score.error)).toEqual([]);
  });

  it("잘린 응답은 TOO_MANY_ITEMS로 기록한다", async () => {
    create.mockResolvedValue({ stop_reason: "max_tokens", content: [] });
    const result = await run([await writeNotice("01")]);
    expect(result.notices[0].score.error).toBe("TOO_MANY_ITEMS");
    expect(readFileSync(join(dir, "latest-errors.md"), "utf8")).toContain("TOO_MANY_ITEMS");
  });

  it("키나 모델 이름 때문에 거절되면 바로 멈춘다", async () => {
    const { default: Anthropic } = await vi.importActual<typeof import("@anthropic-ai/sdk")>(
      "@anthropic-ai/sdk",
    );
    create.mockRejectedValue(
      Anthropic.APIError.generate(401, undefined, "no", new Headers()),
    );
    await expect(run([await writeNotice("01"), await writeNotice("02")])).rejects.toThrow("401");
    expect(create).toHaveBeenCalledTimes(2); // 첫 공지의 시도와 재시도뿐
  });
});

describe("parseModel", () => {
  it("--model이 없으면 ANTHROPIC_MODEL을 쓴다", () => {
    expect(parseModel([], { ANTHROPIC_MODEL: "a" })).toBe("a");
    expect(parseModel(["--model", "b"], { ANTHROPIC_MODEL: "a" })).toBe("b");
  });

  it("모델을 알 수 없거나 npm이 옵션을 가로챘으면 멈춘다", () => {
    expect(() => parseModel([], {})).toThrow();
    expect(() => parseModel(["b"], { ANTHROPIC_MODEL: "a" })).toThrow();
    expect(() => parseModel([], { ANTHROPIC_MODEL: "a", npm_config_model: "b" })).toThrow("--");
  });
});
