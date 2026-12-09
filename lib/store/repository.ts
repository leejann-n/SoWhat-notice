// 공지 저장소 인터페이스. 게스트(local)와 회원(Supabase, STEP 10)이 같은 모양을 쓴다.
import type { Item, Notice } from "@/lib/core/types";

export type NoticePatch = Partial<Omit<Notice, "id">>;
export type ItemPatch = Partial<Omit<Item, "id">>;

export interface NoticeList {
  notices: Notice[]; // 저장일 최신순
  recovered: boolean; // true면 깨진 데이터를 백업하고 빈 상태로 시작했다는 안내가 필요
}

export interface NoticeRepository {
  list(): Promise<NoticeList>;
  get(id: string): Promise<Notice | null>;
  /** 같은 id가 있으면 덮어쓴다 */
  save(notice: Notice): Promise<void>;
  update(id: string, patch: NoticePatch): Promise<Notice>;
  /** 없는 id면 아무 일도 하지 않는다 */
  remove(id: string): Promise<void>;
  updateItem(noticeId: string, itemId: string, patch: ItemPatch): Promise<Notice>;
  clearAll(): Promise<void>;
  /** 복구 안내를 보여 준 뒤 호출하면 recovered가 false가 된다. 백업은 남긴다 */
  acknowledgeRecovery(): Promise<void>;
  /** 바깥(다른 탭·기기)에서 바뀌면 callback을 부른다. 반환값은 구독 해제 함수 */
  subscribe(callback: () => void): () => void;
}

/** message를 그대로 사용자에게 보여 줘도 되는 오류 */
export class StoreError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class StorageQuotaError extends StoreError {
  constructor(options?: ErrorOptions) {
    super("저장 공간이 부족해요. 오래된 공지를 지워 주세요", options);
  }
}

export class NoticeLimitError extends StoreError {
  constructor(readonly oldest: Notice) {
    super("공지는 100개까지 저장할 수 있어요. 오래된 공지를 지워 주세요");
  }
}

export class NotFoundError extends StoreError {
  constructor() {
    super("공지를 찾지 못했어요");
  }
}
