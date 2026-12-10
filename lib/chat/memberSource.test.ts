import { describe, expect, it, vi } from "vitest";
import { createFakeDb } from "@/lib/store/fakeDb";
import { makeNotice } from "@/lib/store/fixtures";
import { createMemberSourceFactory } from "./memberSource";

async function dbWith(...ids: string[]) {
  const db = createFakeDb();
  for (const id of ids) await db.putNotice(makeNotice(id));
  return db;
}

describe("회원 챗봇 데이터 출처 (FR-36, STEP 10)", () => {
  it("DB의 항목을 항목 요약(ItemLite)으로 돌려준다", async () => {
    const source = createMemberSourceFactory(() => dbWith("a"))("u1");
    const items = await (await source).items();
    expect(items.map((i) => i.id)).toEqual(["a-1", "a-2"]);
    expect(items[0]).toMatchObject({
      noticeId: "a",
      noticeTitle: "공지 a",
      type: "deadline",
      due: { date: "2026-12-10", time: "19:00" },
      done: false,
    });
  });

  it("공지 원문은 id로 읽고, 없는 id는 null", async () => {
    const source = await createMemberSourceFactory(() => dbWith("a"))("u1");
    expect(await source.notice("a")).toContain("과제를 제출하세요");
    expect(await source.notice("none")).toBeNull();
  });

  it("사용자 id를 넘겨 그 사용자의 DB 연결을 만든다", async () => {
    const make = vi.fn(() => dbWith("a"));
    await createMemberSourceFactory(make)("user-42");
    expect(make).toHaveBeenCalledWith("user-42");
  });

  it("한 요청 안에서 목록은 한 번만 읽는다", async () => {
    const db = await dbWith("a", "b");
    const before = db.calls;
    const source = await createMemberSourceFactory(() => db)("u1");
    await source.items();
    await source.items();
    expect(db.calls - before).toBe(1);
  });
});
