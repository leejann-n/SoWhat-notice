// 챗봇이 읽는 데이터의 출처. 게스트는 브라우저가 보낸 것, 회원은 서버가 DB에서 읽는다.
import type { ItemLite } from "@/lib/core/chat";
import type { ChatRequest } from "./protocol";

export interface ChatDataSource {
  /** 이 사용자의 모든 항목 요약 */
  items(): Promise<ItemLite[]>;
  /** 공지 원문. 없으면 null */
  notice(id: string): Promise<string | null>;
}

/** 게스트: 요청에 실려 온 항목 요약과, 질문과 가까운 공지의 원문만 안다 */
export function guestSource(request: Pick<ChatRequest, "items" | "notices">): ChatDataSource {
  const notices = new Map((request.notices ?? []).map((n) => [n.id, n.rawText]));
  return {
    items: async () => request.items ?? [],
    notice: async (id) => notices.get(id) ?? null,
  };
}

/**
 * 회원: 서버가 Supabase에서 userId의 항목과 원문을 직접 조회한다.
 * 구현은 `memberSource.ts`의 createMemberSourceFactory, 연결은 `/api/chat` 라우트가 한다.
 */
export type MemberSourceFactory = (userId: string) => Promise<ChatDataSource>;
