import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "./fakeDb";
import { makeNotice } from "./fixtures";
import { getLocalRepository, getRepository, setActiveUser } from "./index";

vi.mock("@/lib/supabase/client", () => ({ getBrowserClient: () => ({}) }));
const fake = createFakeDb();
vi.mock("./supabaseDb", () => ({ createSupabaseDb: () => fake }));

afterEach(() => {
  setActiveUser(null);
  localStorage.clear();
  fake.rows.clear();
});

describe("getRepository (FR-26)", () => {
  it("로그인하지 않으면 local 저장소", () => {
    expect(getRepository()).toBe(getLocalRepository());
  });

  it("로그인하면 supabase 저장소로 바뀌고, 같은 사용자면 같은 인스턴스", async () => {
    setActiveUser("user-1");
    const repo = getRepository();
    expect(repo).not.toBe(getLocalRepository());
    expect(getRepository()).toBe(repo);

    await repo.save(makeNotice("a"));
    expect(fake.rows.has("a")).toBe(true);
    expect(localStorage.getItem("sowhat:v1:notices")).toBeNull();
  });

  it("사용자가 바뀌면 새 저장소(다른 사람의 캐시를 쓰지 않는다)", () => {
    setActiveUser("user-1");
    const first = getRepository();
    setActiveUser("user-2");
    expect(getRepository()).not.toBe(first);
  });

  it("로그아웃하면 게스트로 돌아오고, 게스트 데이터는 그대로다", async () => {
    await getLocalRepository().save(makeNotice("guest"));
    setActiveUser("user-1");
    setActiveUser(null);
    expect(getRepository()).toBe(getLocalRepository());
    expect((await getRepository().list()).notices.map((n) => n.id)).toEqual(["guest"]);
  });
});
