import { beforeEach, describe, expect, it } from "vitest";
import { armSaveHint, dismissSaveHint, shouldShowSaveHint } from "./saveHint";

beforeEach(() => localStorage.clear());

describe("첫 저장 안내 (D44)", () => {
  it("처음에는 보이지 않는다", () => expect(shouldShowSaveHint()).toBe(false));

  it("첫 저장 때 켜지고, 닫으면 다시 뜨지 않는다", () => {
    armSaveHint();
    expect(shouldShowSaveHint()).toBe(true);
    dismissSaveHint();
    expect(shouldShowSaveHint()).toBe(false);
    armSaveHint(); // 두 번째 저장
    expect(shouldShowSaveHint()).toBe(false);
  });

  it("닫지 않고 또 저장해도 처음 한 번만 켜진다", () => {
    armSaveHint();
    armSaveHint();
    dismissSaveHint();
    armSaveHint();
    expect(shouldShowSaveHint()).toBe(false);
  });

  it("저장소를 쓸 수 없어도 오류 없이 안 보인다", () => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error("blocked");
    };
    try {
      expect(() => armSaveHint()).not.toThrow();
      expect(shouldShowSaveHint()).toBe(false);
    } finally {
      Storage.prototype.getItem = original;
    }
  });
});
