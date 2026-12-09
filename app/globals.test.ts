// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8");
const theme = css.slice(css.indexOf("@theme"));

describe("globals.css (DESIGN.md 1·4장)", () => {
  it.each([
    ["ink", "#111111"], ["ink-2", "#45464a"], ["muted", "#8a8b90"], ["canvas", "#f5f5f2"],
    ["surface", "#ffffff"], ["line", "#e6e6e1"], ["line-2", "#d6d6d0"],
    ["lime", "#d4f75c"], ["lime-d", "#9cc41a"], ["lime-s", "#eefbc4"],
    ["deadline", "#e5484d"], ["deadline-s", "#ffe4e2"], ["deadline-hl", "#ffdcd8"],
    ["todo", "#2f6fe0"], ["todo-s", "#e3edff"], ["todo-hl", "#d3e3ff"],
    ["risk", "#c27c0e"], ["risk-s", "#fff3d1"], ["risk-hl", "#ffe7a6"],
    ["dont", "#7357d9"], ["dont-s", "#efeaff"], ["dont-hl", "#e2d9ff"],
  ])("@theme에 --color-%s: %s", (name, value) => {
    expect(theme).toContain(`--color-${name}: ${value};`);
  });

  it("글꼴 변수와 tabular-nums 유틸이 있다", () => {
    expect(css).toMatch(/--font-sans:[^;]*var\(--font-pretendard\)/);
    expect(css).toMatch(/@utility num/);
  });

  it(".marker는 명세의 그라디언트·모서리·clone을 쓰고 칠해지는 애니메이션이 있다", () => {
    expect(css).toContain("linear-gradient(100deg, transparent 0 2%, var(--mc) 3% 96%, transparent 97%)");
    expect(css).toContain("border-radius: 0.25em 0.6em 0.3em 0.7em");
    expect(css).toContain("box-decoration-break: clone");
    expect(css).toContain("-webkit-box-decoration-break: clone");
    expect(css).toMatch(/\.marker\s*{[^}]*animation:\s*marker-paint 0\.4s/);
    expect(css).toMatch(/@keyframes marker-paint/);
  });

  it(".ruled는 줄노트다", () => {
    expect(css).toContain("repeating-linear-gradient(transparent 0 calc(1.9em - 1px), #ebebe6 calc(1.9em - 1px) 1.9em)");
    expect(css).toMatch(/\.ruled\s*{[^}]*line-height: 1\.9em/);
    expect(css).toContain("border-left: 2px solid #f5b5ae");
  });

  it("쾅(0.15초, 1.4→1)과 쭉이(1.2초 반복) 애니메이션", () => {
    expect(css).toMatch(/@keyframes stamp[^}]*scale\(1\.4\)/);
    expect(css).toMatch(/--animate-stamp:[^;]*150ms/);
    expect(css).toMatch(/--animate-mascot:[^;]*1\.2s[^;]*infinite/);
  });

  it("동작 줄이기에서는 모든 애니메이션을 끈다", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none !important/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none !important/);
  });
});
