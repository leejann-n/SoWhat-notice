import { beforeEach, describe, expect, it } from "vitest";
import type { NoticeDb } from "./db";
import { createFakeDb } from "./fakeDb";
import { makeNotice } from "./fixtures";
import { createLocalRepository } from "./local";
import { migrateGuestNotices } from "./migrate";
import { createSupabaseRepository } from "./supabase";

const noDelay = { sleep: async () => {} };
beforeEach(() => localStorage.clear());

async function guestWith(...ids: string[]) {
  const local = createLocalRepository();
  for (const id of ids) await local.save(makeNotice(id));
  return local;
}

describe("게스트 데이터 옮기기 (FR-27)", () => {
  it("전부 옮기면 계정에 들어가고 브라우저는 비워진다", async () => {
    const local = await guestWith("a", "b", "c");
    const db = createFakeDb();

    const result = await migrateGuestNotices(local, createSupabaseRepository(db, noDelay));

    expect(result).toEqual({ moved: 3, failed: 0 });
    expect([...db.rows.keys()].sort()).toEqual(["a", "b", "c"]);
    expect((await local.list()).notices).toEqual([]);
  });

  it("일부 실패하면 실패한 공지만 브라우저에 남긴다", async () => {
    const local = await guestWith("a", "b", "c");
    const inner = createFakeDb();
    const db: NoticeDb = {
      ...inner,
      putNotice: (notice) => (notice.id === "b" ? Promise.reject(new Error("network")) : inner.putNotice(notice)),
    };

    const result = await migrateGuestNotices(local, createSupabaseRepository(db, noDelay));

    expect(result).toEqual({ moved: 2, failed: 1 });
    expect([...inner.rows.keys()].sort()).toEqual(["a", "c"]);
    expect((await local.list()).notices.map((n) => n.id)).toEqual(["b"]);
  });

  it("옮긴 공지의 내용(항목 포함)이 그대로다", async () => {
    const local = await guestWith("a");
    const original = (await local.get("a"))!;
    const db = createFakeDb();
    await migrateGuestNotices(local, createSupabaseRepository(db, noDelay));
    expect(db.rows.get("a")).toEqual(original);
  });

  it("옮길 공지가 없으면 아무 일도 하지 않는다", async () => {
    const db = createFakeDb();
    expect(await migrateGuestNotices(createLocalRepository(), createSupabaseRepository(db, noDelay))).toEqual({
      moved: 0,
      failed: 0,
    });
    expect(db.calls).toBe(0);
  });

  it("계정에 같은 id가 이미 있고 더 최근에 고쳐졌으면 계정 쪽을 지키고 브라우저 것만 정리한다", async () => {
    const local = await guestWith("a");
    const db = createFakeDb();
    db.rows.set("a", makeNotice("a", { title: "계정 값", updatedAt: "2099-01-01T00:00:00.000Z" }));

    const result = await migrateGuestNotices(local, createSupabaseRepository(db, noDelay));

    expect(result).toEqual({ moved: 1, failed: 0 });
    expect(db.rows.get("a")!.title).toBe("계정 값");
  });
});
