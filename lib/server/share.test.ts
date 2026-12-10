import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { createShare, loadSharedNotice, stopShare } from "./share";

type Row = Record<string, unknown>;
const NOW = new Date("2026-12-10T03:00:00Z");
const ID = "V1StGXR8_Z5jdHi6B-myT";
let tables: Record<string, Row[]>;
const selects: { table: string; columns: string }[] = [];
const eqs: { table: string; col: string; val: unknown }[] = [];
const updates: { table: string; patch: Row }[] = [];
let persist = true;

function fake(): SupabaseClient {
  const from = (table: string) => {
    let rows = tables[table] ?? [];
    let patch: Row | null = null;
    const q = {
      select: (columns?: string) => {
        if (columns && !patch) selects.push({ table, columns });
        return q;
      },
      eq: (col: string, val: unknown) => {
        eqs.push({ table, col, val });
        rows = rows.filter((r) => r[col] === val);
        return q;
      },
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      update: (p: Row) => {
        patch = p;
        updates.push({ table, patch: p });
        if (persist) rows.forEach((r) => Object.assign(r, p));
        return q;
      },
      then: (resolve: (v: unknown) => void) => resolve({ data: rows, error: null }),
    };
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

const notice = (extra: Row = {}) => ({
  id: "n1", user_id: "u1", title: "공지", raw_text: "원문 글", notice_date: "2026-12-09", source: "text",
  created_at: "2026-12-09T00:00:00+00:00", share_id: ID, share_expires_at: "2026-12-20T00:00:00+00:00", ...extra,
});
const item = (user: string, id: string, extra: Row = {}) => ({
  notice_id: "n1", id, user_id: user, position: 0, type: "deadline", text: `마감 ${id}`, detail: null,
  due_date: "2026-12-10", due_time: "19:00:00", due_raw: null, evidence: null, needs_review: false, review_reasons: [],
  origin: "ai", done: true, gcal_event_id: "g1", memo: { links: [], facts: [], note: "내 비밀 메모" }, ...extra,
});

beforeEach(() => {
  selects.length = 0;
  eqs.length = 0;
  updates.length = 0;
  persist = true;
  tables = { notices: [notice()], items: [item("u1", "a"), item("someone-else", "z")] };
});

describe("loadSharedNotice", () => {
  it("공유 id 하나에 해당하는 공지와 그 주인의 항목만 돌려준다", async () => {
    const result = await loadSharedNotice(fake(), ID, NOW);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.notice.items.map((i) => i.id)).toEqual(["a"]);
    expect(result.notice.rawText).toBe("원문 글");
    expect(result.expiresAt).toBe("2026-12-20T00:00:00.000Z");
    expect(eqs.filter((e) => e.table === "items")).toEqual([
      { table: "items", col: "notice_id", val: "n1" },
      { table: "items", col: "user_id", val: "u1" },
    ]);
  });
  it("서버만 쓰는 값으로 공지 id와 주인 id를 함께 돌려준다(화면용 공지에는 없다)", async () => {
    const result = await loadSharedNotice(fake(), ID, NOW);
    expect(result.status === "ok" && { n: result.noticeId, o: result.ownerId }).toEqual({ n: "n1", o: "u1" });
  });
  it("내 메모·완료 표시·캘린더 id·소유자 id는 응답에 없다", async () => {
    const result = await loadSharedNotice(fake(), ID, NOW);
    const text = JSON.stringify(result.status === "ok" ? result.notice : result);
    expect(text).not.toContain("내 비밀 메모");
    expect(text).not.toContain("g1");
    expect(text).not.toContain("u1");
    if (result.status === "ok") expect(result.notice.items[0].done).toBe(false);
  });
  it("필요한 열만 읽는다(select *를 쓰지 않는다)", async () => {
    await loadSharedNotice(fake(), ID, NOW);
    for (const s of selects) {
      expect(s.columns).not.toBe("*");
      expect(s.columns).not.toContain("share_id");
      expect(s.columns).not.toContain("gcal_event_id");
      expect(s.columns).not.toMatch(/\bdone\b/);
    }
  });
  it("없는 링크·만료·만료 시각 없음·형식 오류는 모두 gone이고 DB를 읽지 않는 경우도 있다", async () => {
    expect(await loadSharedNotice(fake(), "V1StGXR8_Z5jdHi6B-myX", NOW)).toEqual({ status: "gone" });
    tables.notices = [notice({ share_expires_at: "2026-12-10T02:00:00+00:00" })];
    expect(await loadSharedNotice(fake(), ID, NOW)).toEqual({ status: "gone" });
    tables.notices = [notice({ share_expires_at: null })];
    expect(await loadSharedNotice(fake(), ID, NOW)).toEqual({ status: "gone" });
    selects.length = 0;
    expect(await loadSharedNotice(fake(), "bad", NOW)).toEqual({ status: "gone" });
    expect(selects).toEqual([]);
  });
});

describe("createShare / stopShare", () => {
  const makeId = () => "NEWNEWNEWNEWNEWNEWNEW";
  it("처음 공유하면 새 id와 30일 만료를 저장한다", async () => {
    tables.notices = [notice({ share_id: null, share_expires_at: null })];
    expect(await createShare(fake(), "n1", NOW, makeId)).toEqual({ shareId: "NEWNEWNEWNEWNEWNEWNEW", expiresAt: "2027-01-09T03:00:00.000Z" });
    expect(updates[0].patch).toEqual({ share_id: "NEWNEWNEWNEWNEWNEWNEW", share_expires_at: "2027-01-09T03:00:00.000Z" });
  });
  it("이미 유효한 링크가 있으면 같은 링크를 돌려주고 쓰지 않는다", async () => {
    expect(await createShare(fake(), "n1", NOW, makeId)).toEqual({ shareId: ID, expiresAt: "2026-12-20T00:00:00.000Z" });
    expect(updates).toEqual([]);
  });
  it("만료된 링크는 새 id로 바꾼다(옛 링크는 계속 닫혀 있다)", async () => {
    tables.notices = [notice({ share_expires_at: "2026-12-01T00:00:00+00:00" })];
    const info = await createShare(fake(), "n1", NOW, makeId);
    expect(info?.shareId).toBe("NEWNEWNEWNEWNEWNEWNEW");
  });
  it("저장했다고 했는데 다시 읽어 보니 없으면 성공으로 돌려주지 않고 던진다", async () => {
    tables.notices = [notice({ share_id: null, share_expires_at: null })];
    persist = false;
    await expect(createShare(fake(), "n1", NOW, makeId)).rejects.toThrow();
  });
  it("내 공지가 아니거나 저장 전이면 null", async () => {
    tables.notices = [];
    expect(await createShare(fake(), "n1", NOW, makeId)).toBeNull();
  });
  it("공유 중지는 id와 만료를 모두 지운다", async () => {
    expect(await stopShare(fake(), "n1")).toBe(true);
    expect(updates[0].patch).toEqual({ share_id: null, share_expires_at: null });
    expect(await loadSharedNotice(fake(), ID, NOW)).toEqual({ status: "gone" });
  });
  it("없는 공지의 중지는 false", async () => {
    tables.notices = [];
    expect(await stopShare(fake(), "n1")).toBe(false);
  });
});
