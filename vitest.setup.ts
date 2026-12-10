import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

// 테스트에는 AuthProvider가 없으므로 "로그인 확인이 끝났다"고 알려 저장소 요청이 기다리지 않게 한다.
// 로그인 확인 전 동작을 시험하는 테스트는 resetAuthForTests()로 되돌린다.
// (import는 여기서 하지 않고 테스트 안에서 한다: 테스트 파일의 vi.mock이 먼저 적용돼야 해서)
beforeEach(async () => {
  try {
    (await import("@/lib/store")).markAuthReady();
  } catch {
    // @/lib/store를 모의한 테스트에는 이 함수가 없다
  }
});

afterEach(() => {
  cleanup();
});
