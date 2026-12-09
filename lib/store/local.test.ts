import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeNotice } from "./fixtures";
import { getRepository } from "./index";
import { createLocalRepository, loadPrefs, savePrefs } from "./local";
import { NoticeLimitError, NotFoundError, StorageQuotaError } from "./repository";

const KEY = "sowhat:v1:notices";
const PREFS = "sowhat:v1:prefs";
const BACKUP = "sowhat:backup";

const quotaError = () => new DOMException("full", "QuotaExceededError");

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("저장과 읽기 (FR-24)", () => {
  it("저장한 공지를 그대로 읽는다", async () => {
    const notice = makeNotice("a");
    await createLocalRepository().save(notice);

    const repo = createLocalRepository();
    expect(await repo.get("a")).toEqual(notice);
    expect(await repo.list()).toEqual({ notices: [notice], recovered: false });
  });

  it("처음에는 빈 목록이고 없는 공지는 null이다", async () => {
    const repo = createLocalRepository();
    expect(await repo.list()).toEqual({ notices: [], recovered: false });
    expect(await repo.get("none")).toBeNull();
  });

  it("저장일 최신순으로 돌려준다", async () => {
    const repo = createLocalRepository();
    await repo.save(makeNotice("old", { createdAt: "2026-12-01T00:00:00.000Z" }));
    await repo.save(makeNotice("new", { createdAt: "2026-12-08T00:00:00.000Z" }));
    expect((await repo.list()).notices.map((n) => n.id)).toEqual(["new", "old"]);
  });

  it("같은 id를 저장하면 덮어쓴다", async () => {
    const repo = createLocalRepository();
    await repo.save(makeNotice("a"));
    await repo.save(makeNotice("a", { title: "바뀐 제목" }));
    expect((await repo.list()).notices.map((n) => n.title)).toEqual(["바뀐 제목"]);
  });

  it("형식이 틀린 공지는 저장하지 않고 기존 데이터를 지킨다", async () => {
    const repo = createLocalRepository();
    await repo.save(makeNotice("a"));
    const bad = makeNotice("b");
    bad.items[0].evidence = { quote: "x", start: Number.NaN, end: 1 };

    await expect(repo.save(bad)).rejects.toThrow();
    expect((await repo.list()).notices.map((n) => n.id)).toEqual(["a"]);
  });
});

describe("수정과 삭제", () => {
  it("update는 값을 바꾸고 updatedAt을 갱신한다", async () => {
    const repo = createLocalRepository();
    await repo.save(makeNotice("a"));
    const updated = await repo.update("a", { title: "새 제목" });

    expect(updated.title).toBe("새 제목");
    expect(updated.updatedAt > "2026-12-09T01:00:00.000Z").toBe(true);
    expect(await repo.get("a")).toEqual(updated);
  });

  it("updateItem은 그 항목만 바꾼다", async () => {
    const repo = createLocalRepository();
    await repo.save(makeNotice("a"));
    await repo.updateItem("a", "item-1", { done: true });

    const items = (await repo.get("a"))!.items;
    expect(items.map((i) => i.done)).toEqual([true, false]);
  });

  it("없는 공지나 항목을 고치면 NotFoundError", async () => {
    const repo = createLocalRepository();
    await repo.save(makeNotice("a"));
    await expect(repo.update("none", {})).rejects.toBeInstanceOf(NotFoundError);
    await expect(repo.updateItem("a", "none", {})).rejects.toBeInstanceOf(NotFoundError);
  });

  it("remove는 그 공지만 지운다", async () => {
    const repo = createLocalRepository();
    await repo.save(makeNotice("a"));
    await repo.save(makeNotice("b"));
    await repo.remove("a");
    expect((await repo.list()).notices.map((n) => n.id)).toEqual(["b"]);
  });
});

describe("깨진 데이터 (FR-24)", () => {
  it.each([
    ["깨진 JSON", "{not json"],
    ["형식이 다른 JSON", JSON.stringify([{ id: 1 }])],
  ])("%s은 백업하고 빈 목록 + 안내 플래그", async (_, raw) => {
    localStorage.setItem(KEY, raw);
    const repo = createLocalRepository();

    expect(await repo.list()).toEqual({ notices: [], recovered: true });
    expect(localStorage.getItem(BACKUP)).toBe(raw);
    expect(localStorage.getItem(KEY)).toBeNull();
    // 다시 읽어도 같은 저장소에서는 안내를 놓치지 않는다
    expect((await repo.list()).recovered).toBe(true);
  });

  it("get이 먼저 읽어도 안내 플래그가 남는다", async () => {
    localStorage.setItem(KEY, "{");
    const repo = createLocalRepository();
    expect(await repo.get("a")).toBeNull();
    expect((await repo.list()).recovered).toBe(true);
  });

  it("백업할 공간이 모자라면 원본을 먼저 비우고 옮긴다", async () => {
    localStorage.setItem(KEY, "{");
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === BACKUP && this.getItem(KEY) !== null) throw quotaError();
      original.call(this, key, value);
    });

    expect((await createLocalRepository().list()).recovered).toBe(true);
    expect(localStorage.getItem(BACKUP)).toBe("{");
  });
});

describe("복구 안내 확인 (acknowledgeRecovery)", () => {
  it("호출하면 recovered가 false가 되고 백업은 남는다", async () => {
    localStorage.setItem(KEY, "{");
    const repo = createLocalRepository();
    expect((await repo.list()).recovered).toBe(true);

    await repo.acknowledgeRecovery();

    expect((await repo.list()).recovered).toBe(false);
    expect(localStorage.getItem(BACKUP)).toBe("{");
  });

  it("확인한 뒤에 데이터가 또 깨지면 다시 알린다", async () => {
    localStorage.setItem(KEY, "{");
    const repo = createLocalRepository();
    await repo.list();
    await repo.acknowledgeRecovery();

    localStorage.setItem(KEY, "[");
    expect((await repo.list()).recovered).toBe(true);
  });
});

describe("용량 제한", () => {
  async function fill() {
    const notices = Array.from({ length: 100 }, (_, i) =>
      makeNotice(`n${i}`, { createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }),
    );
    localStorage.setItem(KEY, JSON.stringify(notices));
    return createLocalRepository();
  }

  it("101번째 저장은 거절하고 가장 오래된 공지를 알려 준다", async () => {
    const repo = await fill();
    const error = await repo.save(makeNotice("extra")).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NoticeLimitError);
    expect((error as NoticeLimitError).message).toBe(
      "공지는 100개까지 저장할 수 있어요. 오래된 공지를 지워 주세요",
    );
    expect((error as NoticeLimitError).oldest.id).toBe("n0");
    expect((await repo.list()).notices).toHaveLength(100);
    expect(await repo.get("extra")).toBeNull();
  });

  it("100개여도 기존 공지는 덮어쓸 수 있다", async () => {
    const repo = await fill();
    await repo.save(makeNotice("n5", { title: "수정" }));
    expect((await repo.get("n5"))!.title).toBe("수정");
  });

  it("QuotaExceededError는 사용자용 오류로 바꾼다", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw quotaError();
    });
    const result = createLocalRepository().save(makeNotice("a"));

    await expect(result).rejects.toBeInstanceOf(StorageQuotaError);
    await expect(result).rejects.toThrow("저장 공간이 부족해요. 오래된 공지를 지워 주세요");
  });
});

describe("clearAll (FR-28)", () => {
  it("sowhat: 로 시작하는 키만 전부 지운다", async () => {
    for (const key of [KEY, PREFS, BACKUP, "sowhat:other", "keep", "xsowhat:"]) {
      localStorage.setItem(key, "[]");
    }
    await createLocalRepository().clearAll();
    expect(Object.keys(localStorage).sort()).toEqual(["keep", "xsowhat:"]);
  });

  it("복구 안내 플래그도 지운다", async () => {
    localStorage.setItem(KEY, "{");
    const repo = createLocalRepository();
    await repo.list();
    await repo.clearAll();
    expect((await repo.list()).recovered).toBe(false);
  });
});

describe("subscribe (다른 탭)", () => {
  const fire = (key: string | null) =>
    window.dispatchEvent(new StorageEvent("storage", { key }));

  it("공지가 바뀌거나 전체가 지워질 때만 알리고, 해제하면 멈춘다", () => {
    const callback = vi.fn();
    const unsubscribe = createLocalRepository().subscribe(callback);

    fire("other");
    fire(PREFS);
    expect(callback).not.toHaveBeenCalled();
    fire(KEY);
    fire(null);
    expect(callback).toHaveBeenCalledTimes(2);

    unsubscribe();
    fire(KEY);
    expect(callback).toHaveBeenCalledTimes(2);
  });
});

describe("보기 상태 (prefs)", () => {
  const initial = { types: [], hideDone: false, view: "list" };

  it("없거나 깨졌으면 기본값", () => {
    expect(loadPrefs()).toEqual(initial);
    localStorage.setItem(PREFS, "{");
    expect(loadPrefs()).toEqual(initial);
  });

  it("저장한 값을 읽는다", () => {
    const prefs = { types: ["todo" as const], hideDone: true, view: "calendar" as const };
    savePrefs(prefs);
    expect(loadPrefs()).toEqual(prefs);
  });

  it("공간이 모자라도 예외를 던지지 않는다", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw quotaError();
    });
    expect(() => savePrefs({ types: [], hideDone: true, view: "list" })).not.toThrow();
  });
});

describe("getRepository", () => {
  it("항상 같은 local 저장소를 돌려준다", async () => {
    expect(getRepository()).toBe(getRepository());
    await getRepository().save(makeNotice("a"));
    expect(localStorage.getItem(KEY)).toContain('"id":"a"');
  });
});
