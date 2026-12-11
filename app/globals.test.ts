// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8");
const theme = css.slice(css.indexOf("@theme"));

describe("globals.css (DESIGN.md 1·4장)", () => {
  it.each([
    ["ink", "#111111"], ["ink-2", "#45464a"], ["muted", "#6b6c72"], ["canvas", "#f5f5f2"],
    ["surface", "#ffffff"], ["line", "#e6e6e1"], ["line-2", "#d6d6d0"], ["field", "#85868b"],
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

describe("글자 대비 4.5:1 (PRD 14장)", () => {
  const color = (name: string) => theme.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))![1];
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) =>
      c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it.each([
    ["muted", "surface"], ["muted", "canvas"], ["ink-2", "canvas"],
    ["deadline-t", "surface"], ["deadline-t", "deadline-s"], ["deadline-t", "canvas"],
    ["todo-t", "surface"], ["todo-t", "todo-s"],
    ["risk-t", "surface"], ["risk-t", "risk-s"], ["risk-t", "canvas"],
    ["dont-t", "surface"], ["dont-t", "dont-s"],
  ])("%s 글자는 %s 위에서 4.5:1 이상", (fg, bg) => {
    expect(ratio(color(fg), color(bg))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("입력 요소 경계 대비 3:1 (WCAG 1.4.11, QUALITY C1)", () => {
  const color = (name: string) => theme.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))![1];
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) =>
      c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [hi, lo] = [luminance(color(a)), luminance(color(b))].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  it.each(["surface", "canvas"])("field(입력 경계)는 %s 위에서 3:1 이상이다", (bg) => {
    expect(ratio("field", bg)).toBeGreaterThanOrEqual(3);
  });
  it("옛 테두리(line-2)는 3:1에 못 미친다 — 그래서 입력 요소에는 쓰지 않는다", () => {
    expect(ratio("line-2", "surface")).toBeLessThan(3);
  });
});

describe("입력 요소는 field 테두리를 쓴다", () => {
  const files = [
    "components/ui/ItemCard.tsx",
    "components/notice/NewNotice.tsx",
    "components/notice/ItemEditor.tsx",
    "components/notice/MemoBody.tsx",
    "components/notice/NoticeHeader.tsx",
    "components/notice/FileInput.tsx",
    "components/notice/ImageInput.tsx",
    "components/auth/LoginModal.tsx",
    "components/home/ClearAll.tsx",
    "components/settings/SettingsScreen.tsx",
    "components/chat/ChatParts.tsx",
  ];
  it.each(files)("%s", (file) => {
    const source = readFileSync(file, "utf8");
    expect(source).toContain("border-field");
    // 입력칸·체크박스·입력창 줄에는 옛 테두리가 남지 않는다
    const stale = source.split(/\r?\n/).filter((line) => /(<input|<textarea|type="checkbox"|const FIELD)/.test(line) && line.includes("border-line"));
    expect(stale).toEqual([]);
  });

  it("소개 시연(D52): 카드·형광펜 애니메이션은 끝난 장면이 기본 모양이고(from만 정의), 동작 줄이기에서는 꺼진다", () => {
    expect(css).toMatch(/@keyframes welcome-split\s*{\s*from\s*{[^}]*opacity: 0/);
    expect(css).toMatch(/@keyframes welcome-paint\s*{\s*from\s*{\s*transform: scaleX\(0\)/);
    expect(css).not.toMatch(/@keyframes welcome-(split|paint)\s*{[^@]*\bto\s*{/);
    expect(css).toMatch(/\.welcome-paint\s*{[^}]*transform-box: fill-box/);
    expect(css).toMatch(/\.welcome-card\s*{[^}]*backwards/);
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/animation: none !important/);
  });
});
