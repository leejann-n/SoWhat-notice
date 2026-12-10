// Supabase 저장소가 데이터베이스에 요청하는 일 (FR-26). 저장소 로직과 SQL 호출을 나눠서,
// 로직은 메모리 구현(fakeDb)으로 테스트하고 실제 호출은 supabaseDb가 맡는다.
import type { Item, Notice } from "@/lib/core/types";

export interface NoticeDb {
  listNotices(): Promise<Notice[]>;
  getNotice(id: string): Promise<Notice | null>;
  /**
   * 공지와 항목을 통째로 저장한다. 서버의 updatedAt이 더 새로우면 덮어쓰지 않는다(마지막 수정 유지).
   * 항목은 notice.items와 같게 맞춘다(빠진 항목 삭제). 결과로 서버의 최종 공지를 돌려준다.
   */
  putNotice(notice: Notice): Promise<Notice>;
  /** 공지 본문 값만 바꾼다. 서버 updatedAt이 더 새로우면 건너뛴다. 없는 공지면 null */
  patchNotice(
    id: string,
    patch: Partial<Omit<Notice, "id" | "items">>,
    updatedAt: string,
  ): Promise<Notice | null>;
  /** 항목 하나만 바꾸고 공지 updatedAt을 올린다. 없는 공지·항목이면 null */
  patchItem(
    noticeId: string,
    itemId: string,
    patch: Partial<Omit<Item, "id">>,
    updatedAt: string,
  ): Promise<Notice | null>;
  deleteNotice(id: string): Promise<void>;
  deleteAll(): Promise<void>;
}
