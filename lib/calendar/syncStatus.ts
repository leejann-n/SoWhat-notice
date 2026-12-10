// FR-30 설정 화면의 동기화 상태 문구. 순수 함수만 둔다.
export type SyncState = "idle" | "ok" | "error" | "reconnect";

export function relativeTime(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

export function syncStatusText(s: { state: SyncState; count: number; lastSyncedAt: string | null }, now: Date): string {
  switch (s.state) {
    case "reconnect":
      return "구글 권한이 끊겼어요. 다시 연결해 주세요";
    case "error":
      return "동기화가 잠시 안 됐어요. 저장하거나 이 화면을 다시 열면 다시 시도해요";
    case "ok":
      return s.lastSyncedAt ? `마감 ${s.count}개 동기화됨 · ${relativeTime(s.lastSyncedAt, now)}` : `마감 ${s.count}개 동기화됨`;
    default:
      return "아직 동기화하지 않았어요";
  }
}

/** /settings?calendar= 로 돌아왔을 때 보여 줄 문구. 알 수 없는 값은 null */
export function connectResultMessage(code: string | null): { text: string; tone: "ok" | "warn" } | null {
  switch (code) {
    case "connected":
      return { text: "구글 캘린더를 연결했어요. 마감을 옮기는 중이에요", tone: "ok" };
    case "denied":
      return { text: "구글 캘린더를 연결하지 않았어요. 아래 구독 링크로도 마감을 캘린더에 넣을 수 있어요", tone: "warn" };
    case "failed":
      return { text: "연결하지 못했어요. 잠시 후 다시 시도하거나 아래 구독 링크를 써 주세요", tone: "warn" };
    case "unavailable":
      return { text: ADMIN_NOTICE, tone: "warn" };
    case "login":
      return { text: "로그인한 뒤 연결해 주세요", tone: "warn" };
    default:
      return null;
  }
}

/** 서버에 구글 캘린더 설정(환경 변수)이 없을 때. "연결 안 됨"과 다른 상황이다 */
export const ADMIN_NOTICE = "관리자 설정이 필요해요. 이 서버에 구글 캘린더 설정이 없어서 지금은 연결하거나 동기화할 수 없어요. 아래 구독 링크는 그대로 쓸 수 있어요";

export const TRIAL_NOTICE = "'Google에서 확인하지 않은 앱' 경고가 나올 수 있어요. [고급] → [이동]을 눌러 진행해 주세요";
