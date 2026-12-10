// 게스트가 처음 저장했을 때만 "로그인하면 어디서든 이어 볼 수 있어요"를 한 번 보여 준다 (D44).
const KEY = "sowhat:saveHint"; // 없음 → 아직 저장한 적 없음 · "pending" → 보여 줄 차례 · "done" → 닫았음

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function write(value: string) {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // 안내를 못 남겨도 저장에는 지장이 없다
  }
}

/** 공지를 저장한 직후 부른다. 처음 한 번만 안내를 켠다 */
export function armSaveHint(): void {
  if (read() === null) write("pending");
}

export const shouldShowSaveHint = (): boolean => read() === "pending";

export function dismissSaveHint(): void {
  write("done");
}
