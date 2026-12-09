import { beforeEach, describe, expect, it } from "vitest";
import { setFlash, takeFlash } from "./flash";

beforeEach(() => sessionStorage.clear());

describe("flash", () => {
  it("남긴 알림을 한 번만 읽는다", () => {
    setFlash("저장했어요");
    expect(takeFlash()).toBe("저장했어요");
    expect(takeFlash()).toBeNull();
  });
});
