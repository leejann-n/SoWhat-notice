import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveHomeHint } from "@/lib/core/homeHint";
import { HOME_HINT_KEY, HOME_HINT_SCRIPT, rememberHomeHint } from "./homeHint";

const NOTICES = "sowhat:v1:notices";
const runScript = () => new Function(HOME_HINT_SCRIPT)();

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-home");
});
afterEach(() => localStorage.clear());

describe("HOME_HINT_SCRIPT: <head>의 인라인 스크립트(JS 번들을 기다리지 않는다)", () => {
  const cases: [string | null, string | null][] = [
    [null, null],
    [null, "[]"],
    [null, '[{"id":"a"}]'],
    ["empty", '[{"id":"a"}]'],
    ["data", null],
    ["data", "[]"],
    ["empty", "[]"],
    ["???", "not json"],
  ];
  it.each(cases)("힌트 %s · 공지 %s → resolveHomeHint와 같은 결과를 <html data-home>에 쓴다", (hint, notices) => {
    if (hint !== null) localStorage.setItem(HOME_HINT_KEY, hint);
    if (notices !== null) localStorage.setItem(NOTICES, notices);
    runScript();
    expect(document.documentElement.getAttribute("data-home")).toBe(resolveHomeHint(hint, notices));
  });

  it("저장소를 못 읽어도(예외) 조용히 넘어가고 속성을 안 쓴다", () => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error("blocked");
    };
    try {
      expect(runScript).not.toThrow();
    } finally {
      Storage.prototype.getItem = original;
    }
    expect(document.documentElement.hasAttribute("data-home")).toBe(false);
  });

  it("스크립트는 짧다(HTML에 그대로 들어간다)", () => {
    expect(HOME_HINT_SCRIPT.length).toBeLessThan(400);
  });
});

describe("rememberHomeHint", () => {
  it("공지가 없으면 empty, 있으면 data를 남긴다", () => {
    rememberHomeHint(true);
    expect(localStorage.getItem(HOME_HINT_KEY)).toBe("empty");
    rememberHomeHint(false);
    expect(localStorage.getItem(HOME_HINT_KEY)).toBe("data");
  });
  it("저장소를 못 써도 예외를 던지지 않는다", () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("quota");
    };
    try {
      expect(() => rememberHomeHint(true)).not.toThrow();
    } finally {
      Storage.prototype.setItem = original;
    }
  });
});
