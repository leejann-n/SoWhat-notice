// FR-32 읽기 전용 공유 링크의 규칙. 순수 함수만 둔다.
import type { Item, Notice } from "@/lib/core/types";

export const SHARE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export const SHARE_MESSAGES = {
  gone: "사라졌거나 잘못된 링크예요",
  confirm: "링크를 가진 누구나 볼 수 있어요",
  saveFirst: "먼저 저장하면 공유할 수 있어요",
  copied: "공유 링크를 복사했어요",
  copyFailed: "복사하지 못했어요. 아래 주소를 직접 복사해 주세요",
  stopped: "공유를 멈췄어요. 이전 링크는 더 이상 열리지 않아요",
  failed: "공유하지 못했어요. 잠시 후 다시 시도해 주세요",
  added: "내 목록에 담았어요",
} as const;

/** 공유 주소에 쓰는 id: nanoid 21자(약 126비트). 길이·문자가 다르면 DB에 묻지 않고 바로 없는 링크로 본다 */
export function isShareId(value: string): boolean {
  return /^[A-Za-z0-9_-]{21}$/.test(value);
}

export function shareExpiry(now: Date): string {
  return new Date(now.getTime() + SHARE_DAYS * DAY_MS).toISOString();
}

/** 만료 시각이 없거나 지났거나 읽을 수 없으면 만료다(모르면 열지 않는다) */
export function isExpired(expiresAt: string | null | undefined, now: Date): boolean {
  if (!expiresAt) return true;
  const time = Date.parse(expiresAt);
  return Number.isNaN(time) || time <= now.getTime();
}

/** 남은 날짜(올림). 이미 만료면 0 */
export function daysLeft(expiresAt: string, now: Date): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now.getTime()) / DAY_MS));
}

/** 공유 화면과 [내 목록에 담기]가 쓰는 공지. 소유자 id·내 메모·완료 표시·공유 정보가 없다 */
export type SharedNotice = Pick<Notice, "title" | "rawText" | "noticeDate" | "source" | "items" | "createdAt">;

/** 공유할 때 빼는 것: 내 메모(note)와 완료 표시. 링크·핵심 정보는 받는 사람에게도 쓸모 있어 남긴다 */
export function toSharedItem(item: Item): Item {
  const { note: _note, ...memo } = item.memo;
  void _note;
  const shared: Item = { ...item, done: false, memo };
  delete shared.calendarEventId; // 내 캘린더 일정 id
  return shared;
}

export function toSharedNotice(notice: Pick<Notice, "title" | "rawText" | "noticeDate" | "source" | "items" | "createdAt">): SharedNotice {
  return {
    title: notice.title,
    rawText: notice.rawText,
    noticeDate: notice.noticeDate,
    source: notice.source,
    createdAt: notice.createdAt,
    items: notice.items.map(toSharedItem),
  };
}

/**
 * [내 목록에 담기]: 받는 사람의 새 공지로 복사한다. 공지·항목 id는 새로 만든다
 * (항목 id는 한 사람 안에서 겹치면 안 되고, 주인이 자기 링크를 담을 수도 있다. D46)
 */
export function copyToMine(shared: SharedNotice, makeId: () => string, now: Date): Notice {
  const stamp = now.toISOString();
  return {
    id: makeId(),
    title: shared.title,
    rawText: shared.rawText,
    noticeDate: shared.noticeDate,
    source: shared.source,
    items: shared.items.map((item) => ({ ...toSharedItem(item), id: makeId() })),
    createdAt: stamp,
    updatedAt: stamp,
  };
}
