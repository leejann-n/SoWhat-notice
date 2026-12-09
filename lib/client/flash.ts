// 화면을 옮긴 뒤에도 보여 줄 짧은 알림 ("저장했어요"). 한 번 읽으면 사라진다.
const KEY = "sowhat:flash";

export function setFlash(message: string): void {
  try {
    sessionStorage.setItem(KEY, message);
  } catch {
    // 알림을 못 남겨도 동작에는 지장이 없다
  }
}

export function takeFlash(): string | null {
  try {
    const message = sessionStorage.getItem(KEY);
    if (message !== null) sessionStorage.removeItem(KEY);
    return message;
  } catch {
    return null;
  }
}
