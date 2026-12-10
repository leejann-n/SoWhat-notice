import { afterEach, describe, expect, it, vi } from "vitest";
import { runRepositoryContract } from "./contract";
import { createFakeDb, type FakeDb } from "./fakeDb";
import { makeNotice } from "./fixtures";
import { SAVE_FAILED_MESSAGE, createSupabaseRepository } from "./supabase";
import { StoreError } from "./repository";

const noDelay = { sleep: async () => {} };

let shared: FakeDb = createFakeDb();
runRepositoryContract("supabase(모의 DB)", {
  reset: () => {
    shared = createFakeDb();
  },
  create: () => createSupabaseRepository(shared, noDelay),
});

afterEach(() => vi.restoreAllMocks());

describe("낙관적 업데이트 (FR-26)", () => {
  it("서버 응답을 기다리지 않고 화면용 데이터(캐시)를 먼저 바꾼다", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    await repo.save(makeNotice("a"));

    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const original = db.patchItem.bind(db);
    db.patchItem = async (...args) => {
      await gate;
      return original(...args);
    };
    const seen: boolean[] = [];
    repo.subscribe(async () => {
      // 알림이 온 시점에 서버는 아직 그대로다
      seen.push(db.rows.get("a")!.items[0].done);
    });

    const pending = repo.updateItem("a", "a-1", { done: true });
    await new Promise((resolve) => setTimeout(resolve, 0)); // 서버는 gate에 막혀 있다
    expect(seen).toEqual([false]);
    release();
    await pending;
    expect(db.rows.get("a")!.items[0].done).toBe(true);
  });

  it("저장에 실패하면 되돌리고 안내 문구로 오류를 던진다", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    await repo.save(makeNotice("a"));
    db.failNext(99);

    const error = await repo.updateItem("a", "a-1", { done: true }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(StoreError);
    expect((error as Error).message).toBe("저장하지 못했어요. 잠시 후 다시 시도해 주세요");
    expect(SAVE_FAILED_MESSAGE).toBe("저장하지 못했어요. 잠시 후 다시 시도해 주세요");
    db.failNext(0);
    expect((await repo.get("a"))!.items[0].done).toBe(false);
    expect((await repo.list()).notices[0].items[0].done).toBe(false);
  });

  it("실패하면 자동으로 3번 다시 시도한다 (처음 1번 + 재시도 3번)", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    await repo.save(makeNotice("a"));
    const before = db.calls;
    db.failNext(99);

    await repo.updateItem("a", "a-1", { done: true }).catch(() => {});

    // 첫 시도 1번 + 재시도 3번. 그 뒤 되돌리려고 서버를 다시 읽지는 않는다
    expect(db.calls - before).toBe(4);
  });

  it("재시도 중에 성공하면 오류 없이 저장된다", async () => {
    const db = createFakeDb();
    const onRetry = vi.fn();
    const repo = createSupabaseRepository(db, { ...noDelay, onRetry });
    await repo.save(makeNotice("a"));
    db.failNext(2);

    await repo.updateItem("a", "a-1", { done: true });

    expect(db.rows.get("a")!.items[0].done).toBe(true);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it("없는 항목은 재시도하지 않고 NotFoundError", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    await repo.save(makeNotice("a"));
    const before = db.calls;
    await expect(repo.updateItem("a", "none", {})).rejects.toThrow("공지를 찾지 못했어요");
    expect(db.calls - before).toBeLessThanOrEqual(2); // 확인용 읽기 정도만
  });

  it("저장(save)이 끝내 실패하면 목록에도 남지 않는다", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    db.failNext(99);
    await expect(repo.save(makeNotice("a"))).rejects.toThrow("저장하지 못했어요");
    db.failNext(0);
    expect((await repo.list()).notices).toEqual([]);
  });
});

describe("항목 id는 공지가 달라도 겹치지 않는다 (D46)", () => {
  it("다른 공지의 항목 id를 쓰는 공지는 저장되지 않고, 재시도도 하지 않는다", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    const first = makeNotice("a");
    await repo.save(first);
    const before = db.calls;
    const clash = makeNotice("b", { items: first.items });

    await expect(repo.save(clash)).rejects.toThrow("항목 id가 다른 공지와 겹쳐요");
    expect(db.calls - before).toBe(1);
    expect((await repo.list()).notices.map((n) => n.id)).toEqual(["a"]);
  });

  it("makeNotice의 항목 id는 공지마다 다르다", () => {
    const ids = ["a", "b"].flatMap((id) => makeNotice(id).items.map((i) => i.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("기기 간 동기화 (FR-26)", () => {
  it("앱 포커스가 돌아오면 구독자에게 다시 불러오라고 알린다", () => {
    const repo = createSupabaseRepository(createFakeDb(), noDelay);
    const callback = vi.fn();
    const unsubscribe = repo.subscribe(callback);

    window.dispatchEvent(new Event("focus"));
    expect(callback).toHaveBeenCalledTimes(1);

    unsubscribe();
    window.dispatchEvent(new Event("focus"));
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("탭이 다시 보일 때도 알린다", () => {
    const repo = createSupabaseRepository(createFakeDb(), noDelay);
    const callback = vi.fn();
    repo.subscribe(callback);
    document.dispatchEvent(new Event("visibilitychange")); // jsdom은 기본이 visible
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("다른 기기에서 바꾼 값은 다시 불러오면 보인다", async () => {
    const db = createFakeDb();
    const pc = createSupabaseRepository(db, noDelay);
    const phone = createSupabaseRepository(db, noDelay);
    await pc.save(makeNotice("a"));
    await phone.list();

    await pc.updateItem("a", "a-1", { done: true });

    expect((await phone.list()).notices[0].items[0].done).toBe(true);
  });

  it("같은 공지를 두 기기에서 고치면 updatedAt이 더 늦은 수정이 남는다", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    await repo.save(makeNotice("a"));

    // 다른 기기가 미래 시각으로 제목을 바꿔 둔 상황
    db.rows.set("a", { ...db.rows.get("a")!, title: "다른 기기", updatedAt: "2099-01-01T00:00:00.000Z" });

    const result = await repo.update("a", { title: "내 기기" }); // 내 수정은 더 이르다

    expect(result.title).toBe("다른 기기"); // 서버 값이 남고, 화면도 그 값으로 맞춘다
    expect((await repo.get("a"))!.title).toBe("다른 기기");
  });

  it("더 늦게 고친 쪽이 이긴다", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    await repo.save(makeNotice("a"));
    db.rows.set("a", { ...db.rows.get("a")!, title: "다른 기기", updatedAt: "2026-12-09T02:00:00.000Z" });

    const result = await repo.update("a", { title: "내 기기" });

    expect(result.title).toBe("내 기기");
  });
});

describe("오프라인", () => {
  it("목록을 못 불러오면 마지막으로 본 목록을 보여 준다", async () => {
    const db = createFakeDb();
    const repo = createSupabaseRepository(db, noDelay);
    await repo.save(makeNotice("a"));
    await repo.list();
    db.failNext(99);
    expect((await repo.list()).notices.map((n) => n.id)).toEqual(["a"]);
  });

  it("처음부터 못 불러오면 안내 문구 오류", async () => {
    const db = createFakeDb();
    db.failNext(99);
    await expect(createSupabaseRepository(db, noDelay).list()).rejects.toBeInstanceOf(StoreError);
  });
});
