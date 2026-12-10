// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GENERIC_ERROR } from "./copy";

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", "dev"].includes(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.(ts|tsx)$/.test(name)) out.push(path.replaceAll("\\", "/"));
  }
  return out;
}
const files = ["app", "components", "hooks", "lib"].flatMap((d) => sources(d));
const lines = (pattern: RegExp) =>
  files.flatMap((f) => readFileSync(f, "utf8").split(/\r?\n/).map((line, i) => ({ f, i: i + 1, line })).filter(({ line }) => pattern.test(line)).map(({ f, i, line }) => `${f}:${i} ${line.trim().slice(0, 80)}`));

describe("문구 통일 (QUALITY W3·W4·W6)", () => {
  it("오류 기본 문구는 하나다", () => {
    expect(GENERIC_ERROR).toBe("문제가 생겼어요. 잠시 후 다시 시도해 주세요");
  });

  it("'문제가 생겼어요'는 lib/copy.ts에만 있다(다른 곳은 GENERIC_ERROR를 쓴다)", () => {
    expect(lines(/문제가 생겼어요/).filter((l) => !l.startsWith("lib/copy.ts"))).toEqual([]);
  });

  it("약속형 '다시 시도할게요'는 실제로 재시도할 때만 쓴다 — 지금은 쓰는 곳이 없다", () => {
    expect(lines(/다시 시도할게요/)).toEqual([]);
  });

  it("안내 문구는 '~해 주세요'다: 선택하세요·물어보세요·확인하세요·적어 두세요가 남아 있지 않다", () => {
    expect(lines(/(선택하세요|물어보세요|확인하세요|적어 두세요)/)).toEqual([]);
  });
});
