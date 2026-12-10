// local과 supabase 구현이 함께 통과해야 하는 저장소 테스트 (FR-24·26). 구현마다 이 함수를 부른다.
import { beforeEach, describe, expect, it } from "vitest";
import { makeNotice } from "./fixtures";
import { NotFoundError, type NoticeRepository } from "./repository";

export interface RepositoryHarness {
  /** 각 테스트 전에 부른다. 저장된 데이터를 모두 비운다 */
  reset(): void | Promise<void>;
  /** 같은 저장된 데이터를 보는 새 저장소 (새로고침·다른 기기) */
  create(): NoticeRepository;
}

export function runRepositoryContract(name: string, harness: RepositoryHarness) {
  describe(`${name}: 저장소 공통 규칙`, () => {
    beforeEach(async () => {
      await harness.reset();
    });

    describe("저장과 읽기", () => {
      it("저장한 공지를 그대로 읽는다", async () => {
        const notice = makeNotice("a");
        await harness.create().save(notice);

        const repo = harness.create();
        expect(await repo.get("a")).toEqual(notice);
        expect(await repo.list()).toEqual({ notices: [notice], recovered: false });
      });

      it("처음에는 빈 목록이고 없는 공지는 null이다", async () => {
        const repo = harness.create();
        expect(await repo.list()).toEqual({ notices: [], recovered: false });
        expect(await repo.get("none")).toBeNull();
      });

      it("저장일 최신순으로 돌려준다", async () => {
        const repo = harness.create();
        await repo.save(makeNotice("old", { createdAt: "2026-12-01T00:00:00.000Z" }));
        await repo.save(makeNotice("new", { createdAt: "2026-12-08T00:00:00.000Z" }));
        expect((await repo.list()).notices.map((n) => n.id)).toEqual(["new", "old"]);
      });

      it("같은 id를 저장하면 덮어쓴다", async () => {
        const repo = harness.create();
        await repo.save(makeNotice("a"));
        await repo.save(makeNotice("a", { title: "바뀐 제목" }));
        expect((await repo.list()).notices.map((n) => n.title)).toEqual(["바뀐 제목"]);
      });

      it("덮어쓸 때 빠진 항목은 지운다", async () => {
        const repo = harness.create();
        const notice = makeNotice("a");
        await repo.save(notice);
        await repo.save({ ...notice, items: notice.items.slice(0, 1) });
        expect((await repo.get("a"))!.items.map((i) => i.id)).toEqual(["a-1"]);
      });

      it("형식이 틀린 공지는 저장하지 않고 기존 데이터를 지킨다", async () => {
        const repo = harness.create();
        await repo.save(makeNotice("a"));
        const bad = makeNotice("b");
        bad.items[0].evidence = { quote: "x", start: Number.NaN, end: 1 };

        await expect(repo.save(bad)).rejects.toThrow();
        expect((await repo.list()).notices.map((n) => n.id)).toEqual(["a"]);
      });
    });

    describe("수정과 삭제", () => {
      it("update는 값을 바꾸고 updatedAt을 갱신한다", async () => {
        const repo = harness.create();
        await repo.save(makeNotice("a"));
        const updated = await repo.update("a", { title: "새 제목" });

        expect(updated.title).toBe("새 제목");
        expect(updated.updatedAt > "2026-12-09T01:00:00.000Z").toBe(true);
        expect(await repo.get("a")).toEqual(updated);
        expect(await harness.create().get("a")).toEqual(updated);
      });

      it("updateItem은 그 항목만 바꾼다", async () => {
        const repo = harness.create();
        await repo.save(makeNotice("a"));
        await repo.updateItem("a", "a-1", { done: true });

        const items = (await harness.create().get("a"))!.items;
        expect(items.map((i) => i.done)).toEqual([true, false]);
      });

      it("없는 공지나 항목을 고치면 NotFoundError", async () => {
        const repo = harness.create();
        await repo.save(makeNotice("a"));
        await expect(repo.update("none", {})).rejects.toBeInstanceOf(NotFoundError);
        await expect(repo.updateItem("a", "none", {})).rejects.toBeInstanceOf(NotFoundError);
      });

      it("remove는 그 공지만 지우고, 없는 id는 아무 일도 하지 않는다", async () => {
        const repo = harness.create();
        await repo.save(makeNotice("a"));
        await repo.save(makeNotice("b"));
        await repo.remove("a");
        await repo.remove("none");
        expect((await repo.list()).notices.map((n) => n.id)).toEqual(["b"]);
      });
    });

    describe("clearAll", () => {
      it("모든 공지를 지운다", async () => {
        const repo = harness.create();
        await repo.save(makeNotice("a"));
        await repo.save(makeNotice("b"));
        await repo.clearAll();
        expect((await harness.create().list()).notices).toEqual([]);
      });
    });
  });
}
