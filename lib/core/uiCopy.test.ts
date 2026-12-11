// @vitest-environment node
// 화면에 보이는 글자(문자열·JSX 글자)에 옛 입력 용어 "던지기" 계열이 남지 않게 지킨다 (D53).
// 주석·문서·테스트 코드는 검사하지 않는다(코드의 "예외를 던진다"는 다른 뜻이다). 주소·식별자·DB 열 이름은 글자 리터럴이 아니면 대상이 아니다.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const OLD_TERM = /던지|던진|던져|던짐/;
const ROOTS = ["app", "components", "lib", "hooks"];
const SKIP_DIR = new Set(["node_modules", ".next", "coverage"]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (SKIP_DIR.has(name)) return [];
    if (statSync(path).isDirectory()) return sourceFiles(path);
    const isCode = /\.(ts|tsx)$/.test(name) && !/\.(test|spec)\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts");
    return isCode ? [path] : [];
  });
}

/** 문자열 리터럴·템플릿 글자·JSX 글자만 모은다(주석은 파서가 건너뛴다) */
export function visibleTexts(code: string, fileName = "x.tsx"): string[] {
  const source = ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isJsxText(node)) found.push(node.text);
    else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("화면 문구에 옛 용어(던지기) 금지 (D53)", () => {
  it("검사기가 주석은 건너뛰고 글자는 잡는다", () => {
    expect(visibleTexts('// 예외를 던진다\nconst a = "공지를 던져 보세요";').filter((t) => OLD_TERM.test(t))).toEqual(["공지를 던져 보세요"]);
    expect(visibleTexts("/* 던지기 */ export const x = <p>＋ 던지기</p>;").filter((t) => OLD_TERM.test(t))).toEqual(["＋ 던지기"]);
    expect(visibleTexts("const t = `던진 공지 ${n}개`;").filter((t) => OLD_TERM.test(t))).toHaveLength(1);
    expect(visibleTexts("// 던지기\n/** 던져 */ const ok = 1;").filter((t) => OLD_TERM.test(t))).toEqual([]);
  });

  it("app·components·lib·hooks의 화면 코드에 '던지'·'던진'·'던져'·'던짐'이 없다", () => {
    const hits = ROOTS.flatMap(sourceFiles).flatMap((file) =>
      visibleTexts(readFileSync(file, "utf8"), file)
        .filter((text) => OLD_TERM.test(text))
        .map((text) => `${file}: ${text.trim().slice(0, 60)}`),
    );
    expect(hits).toEqual([]);
  });
});
