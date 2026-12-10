// Notice ↔ DB 행 변환 (PRD 11장 DB 테이블). 순수 함수.
import type { Item, Notice } from "@/lib/core/types";

export interface NoticeRow {
  id: string;
  user_id: string;
  title: string;
  source: Notice["source"];
  raw_text: string;
  notice_date: string;
  share_id: string | null;
  share_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ItemRow {
  notice_id: string;
  id: string;
  user_id: string;
  position: number;
  type: Item["type"];
  text: string;
  detail: string | null;
  due_date: string | null;
  due_time: string | null;
  due_raw: string | null;
  evidence: Item["evidence"];
  needs_review: boolean;
  review_reasons: Item["reviewReasons"];
  origin: Item["origin"];
  done: boolean;
  gcal_event_id: string | null;
  memo: Item["memo"];
}

export function toNoticeRow(notice: Notice, userId: string): NoticeRow {
  return {
    id: notice.id,
    user_id: userId,
    title: notice.title,
    source: notice.source,
    raw_text: notice.rawText,
    notice_date: notice.noticeDate,
    share_id: notice.shareId ?? null,
    share_expires_at: notice.shareExpiresAt ?? null,
    created_at: notice.createdAt,
    updated_at: notice.updatedAt,
  };
}

export function toItemRow(noticeId: string, item: Item, position: number, userId: string): ItemRow {
  return {
    notice_id: noticeId,
    id: item.id,
    user_id: userId,
    position,
    type: item.type,
    text: item.text,
    detail: item.detail ?? null,
    due_date: item.due?.date ?? null,
    due_time: item.due?.time ?? null,
    due_raw: item.due?.raw ?? null,
    evidence: item.evidence,
    needs_review: item.needsReview,
    review_reasons: item.reviewReasons,
    origin: item.origin,
    done: item.done,
    gcal_event_id: item.calendarEventId ?? null,
    memo: item.memo,
  };
}

/** Item의 일부 값(patch)을 열 이름으로 바꾼다. 들어 있는 키만 담는다 */
export function toItemColumns(patch: Partial<Omit<Item, "id">>): Partial<ItemRow> {
  const columns: Partial<ItemRow> = {};
  if ("type" in patch) columns.type = patch.type;
  if ("text" in patch) columns.text = patch.text;
  if ("detail" in patch) columns.detail = patch.detail ?? null;
  if ("due" in patch) {
    columns.due_date = patch.due?.date ?? null;
    columns.due_time = patch.due?.time ?? null;
    columns.due_raw = patch.due?.raw ?? null;
  }
  if ("evidence" in patch) columns.evidence = patch.evidence ?? null;
  if ("needsReview" in patch) columns.needs_review = patch.needsReview;
  if ("reviewReasons" in patch) columns.review_reasons = patch.reviewReasons;
  if ("origin" in patch) columns.origin = patch.origin;
  if ("done" in patch) columns.done = patch.done;
  if ("calendarEventId" in patch) columns.gcal_event_id = patch.calendarEventId ?? null;
  if ("memo" in patch) columns.memo = patch.memo;
  return columns;
}

export function toNoticeColumns(
  patch: Partial<Omit<Notice, "id" | "items">>,
): Partial<NoticeRow> {
  const columns: Partial<NoticeRow> = {};
  if ("title" in patch) columns.title = patch.title;
  if ("source" in patch) columns.source = patch.source;
  if ("rawText" in patch) columns.raw_text = patch.rawText;
  if ("noticeDate" in patch) columns.notice_date = patch.noticeDate;
  if ("shareId" in patch) columns.share_id = patch.shareId ?? null;
  if ("shareExpiresAt" in patch) columns.share_expires_at = patch.shareExpiresAt ?? null;
  if ("createdAt" in patch) columns.created_at = patch.createdAt;
  if ("updatedAt" in patch) columns.updated_at = patch.updatedAt;
  return columns;
}

const iso = (value: string) => new Date(value).toISOString();

export function fromItemRow(row: ItemRow): Item {
  const item: Item = {
    id: row.id,
    type: row.type,
    text: row.text,
    evidence: row.evidence,
    needsReview: row.needs_review,
    reviewReasons: row.review_reasons,
    origin: row.origin,
    done: row.done,
    memo: row.memo,
  };
  if (row.detail !== null) item.detail = row.detail;
  if (row.due_date !== null) {
    item.due = { date: row.due_date, raw: row.due_raw ?? "" };
    if (row.due_time !== null) item.due.time = row.due_time.slice(0, 5); // 'HH:mm:ss' → 'HH:mm'
  }
  if (row.gcal_event_id !== null) item.calendarEventId = row.gcal_event_id;
  return item;
}

export function fromRows(row: NoticeRow, itemRows: ItemRow[]): Notice {
  const notice: Notice = {
    id: row.id,
    title: row.title,
    rawText: row.raw_text,
    noticeDate: row.notice_date,
    items: [...itemRows].sort((a, b) => a.position - b.position).map(fromItemRow),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    source: row.source,
  };
  if (row.share_id !== null) notice.shareId = row.share_id;
  if (row.share_expires_at) notice.shareExpiresAt = iso(row.share_expires_at);
  return notice;
}
