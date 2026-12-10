import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "./fakeDb";
import { makeNotice } from "./fixtures";
import { getLocalRepository, getRepository, markAuthReady, resetAuthForTests, setActiveUser } from "./index";

const requestSync = vi.fn();
vi.mock("@/lib/client/calendarSync", () => ({ requestCalendarSync: () => requestSync() }));
vi.mock("@/lib/supabase/client", () => ({ getBrowserClient: () => ({}) }));
const fake = createFakeDb();
vi.mock("./supabaseDb", () => ({ createSupabaseDb: () => fake }));

afterEach(() => {
  requestSync.mockClear();
  setActiveUser(null);
  localStorage.clear();
  fake.rows.clear();
});

describe("getRepository (FR-26)", () => {
  beforeEach(() => markAuthReady());

  it("항상 같은 관문 객체", () => {
    expect(getRepository()).toBe(getRepository());
  });

  it("로그인하지 않으면 local 저장소로 간다", async () => {
    await getRepository().save(makeNotice("a"));
    expect(localStorage.getItem("sowhat:v1:notices")).toContain('"id":"a"');
    expect(fake.rows.size).toBe(0);
  });

  it("로그인하면 supabase 저장소로 가고 브라우저에는 쓰지 않는다", async () => {
    setActiveUser("user-1");
    await getRepository().save(makeNotice("a"));
    expect(fake.rows.has("a")).toBe(true);
    expect(localStorage.getItem("sowhat:v1:notices")).toBeNull();
  });

  it("사용자가 바뀌면 다른 사람의 캐시를 쓰지 않는다", async () => {
    setActiveUser("user-1");
    await getRepository().save(makeNotice("a"));
    fake.rows.clear();
    setActiveUser("user-2");
    expect((await getRepository().list()).notices).toEqual([]);
  });

  it("로그아웃하면 게스트로 돌아오고, 게스트 데이터는 그대로다", async () => {
    await getLocalRepository().save(makeNotice("guest"));
    setActiveUser("user-1");
    setActiveUser(null);
    expect((await getRepository().list()).notices.map((n) => n.id)).toEqual(["guest"]);
  });
});

describe("로그인 확인 전의 요청 (회원이 게스트 저장소를 읽지 않게)", () => {
  it("확인이 끝날 때까지 기다렸다가 회원 저장소로 간다", async () => {
    resetAuthForTests();
    await fake.putNotice(makeNotice("cloud"));
    await getLocalRepository().save(makeNotice("guest"));

    const pending = getRepository().list();
    let settled = false;
    void pending.then(() => (settled = true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(settled).toBe(false); // 아직 모른다

    setActiveUser("user-1");
    markAuthReady();
    expect((await pending).notices.map((n) => n.id)).toEqual(["cloud"]);
  });

  it("구독도 확인 뒤에 맞는 저장소에 건다", async () => {
    resetAuthForTests();
    const callback = vi.fn();
    const off = getRepository().subscribe(callback);
    markAuthReady();
    await new Promise((resolve) => setTimeout(resolve, 0));
    window.dispatchEvent(new StorageEvent("storage", { key: "sowhat:v1:notices" }));
    expect(callback).toHaveBeenCalledTimes(1);
    off();
  });
});

describe("캘린더 동기화 요청 (FR-30)", () => {
  beforeEach(() => markAuthReady());

  it("회원이 저장·수정·삭제하면 동기화를 부탁한다", async () => {
    setActiveUser("user-1");
    const repo = getRepository();
    await repo.save(makeNotice("a"));
    await repo.update("a", { title: "바뀐 제목" });
    await repo.remove("a");
    expect(requestSync).toHaveBeenCalledTimes(3);
  });

  it("게스트는 부탁하지 않는다", async () => {
    await getRepository().save(makeNotice("a"));
    expect(requestSync).not.toHaveBeenCalled();
  });

  it("쓰기가 실패하면 부탁하지 않는다", async () => {
    setActiveUser("user-1");
    await expect(getRepository().update("없는공지", { title: "x" })).rejects.toThrow();
    expect(requestSync).not.toHaveBeenCalled();
  });
});
