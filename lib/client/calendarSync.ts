// 구글 캘린더 동기화를 서버에 부탁하는 브라우저 쪽 도우미 (FR-30)
// 연결하지 않은 사용자는 요청을 보내지 않는다(설정 화면이 상태를 알 때 표시를 남긴다).
const FLAG = "sowhat:gcal";
const DEBOUNCE_MS = 1500;
let timer: ReturnType<typeof setTimeout> | undefined;

export function setCalendarConnected(connected: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (connected) localStorage.setItem(FLAG, "1");
    else localStorage.removeItem(FLAG);
  } catch {
    // 저장소를 못 쓰면 자동 동기화만 건너뛴다
  }
}

function isConnected(): boolean {
  try {
    return typeof window !== "undefined" && localStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
}

export interface SyncResponse {
  status: "ok" | "error" | "reconnect" | "not_connected" | "unavailable";
  count?: number;
}

/** 지금 바로 동기화하고 결과를 돌려준다. 네트워크 오류는 error로 본다 */
export async function syncCalendarNow(): Promise<SyncResponse> {
  try {
    const response = await fetch("/api/calendar/sync", { method: "POST" });
    if (!response.ok) return { status: "error" };
    return (await response.json()) as SyncResponse;
  } catch {
    return { status: "error" };
  }
}

/** 저장·수정·삭제·완료 뒤에 부른다. 연달아 부르면 한 번으로 모은다. 실패해도 다음 기회에 따라잡는다 */
export function requestCalendarSync(): void {
  if (!isConnected()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    void syncCalendarNow();
  }, DEBOUNCE_MS);
}
