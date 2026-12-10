import { describe, expect, it } from "vitest";
import { makeNotice } from "./fixtures";
import { fromRows, toItemColumns, toItemRow, toNoticeRow } from "./rows";

const USER = "00000000-0000-0000-0000-0000000000a1";

describe("행 변환", () => {
  it("공지 → 행 → 공지로 값이 그대로 돌아온다", () => {
    const notice = makeNotice("a", { shareId: "share-1", shareExpiresAt: "2027-01-09T03:00:00.000Z" });
    const rows = notice.items.map((item, i) => toItemRow(notice.id, item, i, USER));
    expect(fromRows(toNoticeRow(notice, USER), rows)).toEqual(notice);
  });

  it("DB의 time 형식(HH:mm:ss)과 timestamptz 형식을 되돌린다", () => {
    const notice = makeNotice("a");
    const noticeRow = {
      ...toNoticeRow(notice, USER),
      created_at: "2026-12-09T01:00:00+00:00",
      updated_at: "2026-12-09T01:00:00+00:00",
    };
    const rows = notice.items.map((item, i) => ({
      ...toItemRow(notice.id, item, i, USER),
      due_time: item.due?.time ? `${item.due.time}:00` : null,
    }));
    expect(fromRows(noticeRow, rows)).toEqual(notice);
  });

  it("항목은 position 순서로 돌려준다", () => {
    const notice = makeNotice("a");
    const rows = notice.items.map((item, i) => toItemRow(notice.id, item, i, USER)).reverse();
    expect(fromRows(toNoticeRow(notice, USER), rows).items.map((i) => i.id)).toEqual([
      "a-1",
      "a-2",
    ]);
  });

  it("행에는 항상 user_id가 들어간다", () => {
    const notice = makeNotice("a");
    expect(toNoticeRow(notice, USER).user_id).toBe(USER);
    expect(toItemRow(notice.id, notice.items[0], 0, USER).user_id).toBe(USER);
  });

  it("toItemColumns는 patch에 있는 키만 담는다", () => {
    expect(toItemColumns({ done: true })).toEqual({ done: true });
    expect(toItemColumns({ due: undefined })).toEqual({
      due_date: null,
      due_time: null,
      due_raw: null,
    });
  });
});
