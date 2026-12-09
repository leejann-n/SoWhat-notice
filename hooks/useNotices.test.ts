import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { makeNotice } from "@/lib/store/fixtures";
import { createLocalRepository } from "@/lib/store/local";
import { useNotices } from "./useNotices";

const KEY = "sowhat:v1:notices";

beforeEach(() => localStorage.clear());

async function setup(...ids: string[]) {
  const repo = createLocalRepository();
  for (const id of ids) await repo.save(makeNotice(id));
  const view = renderHook(() => useNotices(repo));
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  const current = () => view.result.current;
  const ids_ = () => current().notices.map((n) => n.id);
  return { repo, current, ids: ids_ };
}

describe("useNotices", () => {
  it("저장된 목록을 불러온다", async () => {
    const { ids, current } = await setup("a");
    expect(ids()).toEqual(["a"]);
    expect(current().recovered).toBe(false);
    expect(current().error).toBeNull();
  });

  it("저장과 수정이 목록에 반영된다", async () => {
    const { current, ids } = await setup();
    await act(async () => {
      expect(await current().save(makeNotice("a"))).toBe(true);
    });
    expect(ids()).toEqual(["a"]);

    await act(async () => {
      await current().update("a", { title: "새 제목" });
    });
    expect(current().notices[0].title).toBe("새 제목");
  });

  it("삭제 후 되돌리면 그대로 다시 나타난다", async () => {
    const { current, ids } = await setup("a");
    const before = current().notices[0];

    await act(async () => {
      await current().remove("a");
    });
    expect(ids()).toEqual([]);
    expect(current().lastRemoved).toEqual(before);

    await act(async () => {
      await current().undoRemove();
    });
    expect(current().notices).toEqual([before]);
    expect(current().lastRemoved).toBeNull();
  });

  it("마지막으로 지운 것 하나만 되돌린다", async () => {
    const { current, ids } = await setup("a", "b");
    await act(async () => {
      await current().remove("a");
      await current().remove("b");
    });
    await act(async () => {
      await current().undoRemove();
    });
    expect(ids()).toEqual(["b"]);
  });

  it("완료 체크를 켜고 끈다. 놓치면·금지는 바뀌지 않는다 (FR-20)", async () => {
    const { current } = await setup("a");
    const done = () => current().notices[0].items.map((i) => i.done);

    await act(async () => {
      await current().toggleDone("a", "item-1");
      await current().toggleDone("a", "item-2");
    });
    expect(done()).toEqual([true, false]);

    await act(async () => {
      await current().toggleDone("a", "item-1");
    });
    expect(done()).toEqual([false, false]);
  });

  it("실패하면 false와 사용자용 오류 문구를 주고, 다음 성공 때 지운다", async () => {
    const { current } = await setup("a");
    await act(async () => {
      expect(await current().update("none", {})).toBe(false);
    });
    expect(current().error).toBe("공지를 찾지 못했어요");

    await act(async () => {
      await current().update("a", {});
    });
    expect(current().error).toBeNull();
  });

  it("다른 탭의 변경을 반영한다", async () => {
    const { ids } = await setup();
    localStorage.setItem(KEY, JSON.stringify([makeNotice("other")]));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    });
    await waitFor(() => expect(ids()).toEqual(["other"]));
  });

  it("깨진 데이터면 안내 플래그를 준다", async () => {
    localStorage.setItem(KEY, "{");
    const { current, ids } = await setup();
    expect(ids()).toEqual([]);
    expect(current().recovered).toBe(true);
  });

  it("안내를 확인하면 플래그가 꺼지고 백업은 남는다", async () => {
    localStorage.setItem(KEY, "{");
    const { current } = await setup();

    await act(async () => {
      expect(await current().acknowledgeRecovery()).toBe(true);
    });

    expect(current().recovered).toBe(false);
    expect(localStorage.getItem("sowhat:backup")).toBe("{");
  });
});
