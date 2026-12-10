// 통합: 게스트로 공지 3개 저장 → 로그인 → 옮기기 → 브라우저가 비워지고 계정에 3개 (FR-27)
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "@/lib/store/fakeDb";
import { makeNotice } from "@/lib/store/fixtures";
import { getLocalRepository, getRepository } from "@/lib/store";
import { AuthProvider } from "./AuthProvider";

const db = createFakeDb();
let signedIn: User | null = null;
vi.mock("@/lib/supabase/client", () => ({
  isSupabaseConfigured: () => true,
  getBrowserClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: signedIn ? { user: signedIn } : null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
}));
vi.mock("@/lib/store/supabaseDb", () => ({ createSupabaseDb: () => db }));

const user = { id: "u1", email: "kim@example.com", user_metadata: {} } as unknown as User;

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  db.rows.clear();
  signedIn = null;
  for (const id of ["a", "b", "c"]) await getLocalRepository().save(makeNotice(id));
});

describe("게스트 데이터 옮기기 (FR-27)", () => {
  it("로그인 직후 개수를 묻고, [옮기기]로 계정에 옮기고 브라우저를 비운다", async () => {
    signedIn = user;
    render(<AuthProvider><p>화면</p></AuthProvider>);

    expect(await screen.findByRole("dialog", { name: "공지 3개를 내 계정으로 옮길까요?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "옮기기" }));

    await waitFor(() => expect(db.rows.size).toBe(3));
    expect((await getLocalRepository().list()).notices).toEqual([]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sessionStorage.getItem("sowhat:flash")).toBe("공지 3개를 내 계정으로 옮겼어요");
    expect((await getRepository().list()).notices).toHaveLength(3); // 회원 저장소로 읽는다
  });

  it("[나중에]는 그대로 두고, 다음에는 다시 묻지 않는다", async () => {
    signedIn = user;
    const first = render(<AuthProvider><p>화면</p></AuthProvider>);
    await userEvent.click(await screen.findByRole("button", { name: "나중에" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect((await getLocalRepository().list()).notices).toHaveLength(3);
    expect(db.rows.size).toBe(0);

    first.unmount();
    render(<AuthProvider><p>화면</p></AuthProvider>);
    await screen.findByText("화면");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("게스트(비로그인)에게는 묻지 않는다", async () => {
    render(<AuthProvider><p>화면</p></AuthProvider>);
    await screen.findByText("화면");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
