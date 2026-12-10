// 회원: 서버가 Supabase에서 항목과 원문을 직접 읽는다 (게스트는 브라우저가 보낸 값을 쓴다).
// RLS가 걸린 DB 연결로 읽으므로 로그인한 본인의 공지만 보인다.
import { toItemLites } from "@/lib/core/chat";
import type { NoticeDb } from "@/lib/store/db";
import { ITEMS_MAX } from "./protocol";
import type { ChatDataSource } from "./source";

/** userId의 DB 연결을 만드는 함수를 받아 MemberSourceFactory를 만든다. 연결 준비가 비동기여도 된다 */
export function createMemberSourceFactory(
  connect: (userId: string) => NoticeDb | Promise<NoticeDb>,
): (userId: string) => Promise<ChatDataSource> {
  return async (userId) => {
    const db = await connect(userId);
    let notices: ReturnType<NoticeDb["listNotices"]> | undefined;
    return {
      // 게스트 요청과 같은 상한을 둔다. 최신 공지부터 담긴다
      items: async () => toItemLites(await (notices ??= db.listNotices())).slice(0, ITEMS_MAX),
      notice: async (id) => (await db.getNotice(id))?.rawText ?? null,
    };
  };
}
