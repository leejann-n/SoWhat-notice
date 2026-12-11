import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "@/lib/store/fakeDb";
import { makeNotice } from "@/lib/store/fixtures";
import { getLocalRepository } from "@/lib/store";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { SettingsScreen } from "./SettingsScreen";

const db = createFakeDb();
let signedIn: User | null = null;
const signOut = vi.fn().mockResolvedValue({});
vi.mock("@/lib/supabase/client", () => ({
  isSupabaseConfigured: () => true,
  getBrowserClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: signedIn ? { user: signedIn } : null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut,
    },
  }),
}));
vi.mock("@/components/settings/CalendarConnect", () => ({ CalendarConnect: () => null })); // 이 화면의 동작만 시험한다
vi.mock("@/lib/store/calendarLink", () => ({
  getOrCreateIcsToken: async () => "t".repeat(32),
  regenerateIcsToken: async () => "n".repeat(32),
}));
vi.mock("@/lib/store/supabaseDb", () => ({ createSupabaseDb: () => db }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/components/auth/MigratePrompt", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/auth/MigratePrompt")>()),
  MigratePrompt: () => null, // 이 화면의 버튼만 시험한다
}));

const user = { id: "u1", email: "kim@example.com", user_metadata: {} } as unknown as User;
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  db.rows.clear();
  signedIn = null;
});

const renderScreen = () => render(<AuthProvider><SettingsScreen /></AuthProvider>);

describe("설정 화면", () => {
  it("비로그인: 로그인 안내와 [로그인], 탈퇴 버튼은 없다", async () => {
    renderScreen();
    expect(await screen.findByText(/로그인하지 않았어요/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "회원 탈퇴" })).toBeNull();
  });

  it("로그인: 계정 이메일과 [로그아웃]", async () => {
    signedIn = user;
    renderScreen();
    expect(await screen.findByText("kim@example.com", { selector: "p" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(signOut).toHaveBeenCalled();
  });

  it("브라우저에 남은 공지를 설정에서 다시 옮길 수 있다 (나중에 → 설정)", async () => {
    signedIn = user;
    await getLocalRepository().save(makeNotice("a"));
    renderScreen();
    await userEvent.click(await screen.findByRole("button", { name: "공지 1개를 내 계정으로 옮기기" }));
    expect(await screen.findByText("공지 1개를 내 계정으로 옮겼어요")).toBeInTheDocument();
    expect(db.rows.has("a")).toBe(true);
    expect((await getLocalRepository().list()).notices).toEqual([]);
  });
});

describe("서비스 소개 링크 (D56)", () => {
  it("설정 맨 아래(진단 기록보다 뒤)에서 소개 화면(?tour=1)으로 간다", async () => {
    renderScreen();
    const link = await screen.findByRole("link", { name: "서비스 소개" });
    expect(link).toHaveAttribute("href", "/welcome?tour=1");
    const diag = screen.getByText("진단 기록 보기");
    expect(diag.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("진단 기록 보기", () => {
  it("설정 화면 맨 아래(회원 탈퇴보다 뒤)에 접힌 채로 있다", async () => {
    signedIn = user;
    renderScreen();
    await screen.findByText("kim@example.com", { selector: "p" }); // 로그인이 확인되면 화면이 새로 만들어진다
    const details = screen.getByText("진단 기록 보기").closest("details")!;
    expect(details.open).toBe(false);
    const main = screen.getByRole("main");
    expect(main.lastElementChild?.tagName).toBe("FOOTER"); // 맨 끝은 서비스 소개 링크(D56), 그 바로 앞이 진단 기록
    expect(main.lastElementChild?.previousElementSibling).toBe(details);
    const deleteButton = screen.getByRole("button", { name: "회원 탈퇴" });
    expect(deleteButton.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("비로그인에서도 보인다", async () => {
    renderScreen();
    expect(await screen.findByText("진단 기록 보기")).toBeInTheDocument();
  });
});

describe("회원 탈퇴 (FR-28)", () => {
  async function openDialog() {
    signedIn = user;
    renderScreen();
    await userEvent.click(await screen.findByRole("button", { name: "회원 탈퇴" }));
  }

  it("'탈퇴'를 입력해야 실행되고, 성공하면 로그인 상태를 정리하고 홈으로 간다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    await openDialog();
    const run = screen.getByRole("button", { name: "탈퇴하기" });
    expect(run).toBeDisabled();

    await userEvent.type(screen.getByLabelText("확인 문구"), "탈퇴");
    await userEvent.click(run);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(fetchMock).toHaveBeenCalledWith("/api/account/delete", { method: "POST" });
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(JSON.parse(localStorage.getItem("sw-auth-diag:signout") ?? "null")).toMatchObject({ source: "delete" }); // 탈퇴로 끊는 것은 사용자가 한 일이다
    expect(sessionStorage.getItem("sowhat:flash")).toBe("탈퇴했어요. 계정과 공지를 모두 지웠어요");
  });

  it("실패하면 안내 문구를 보여 주고 화면에 머문다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요" }), { status: 500 })),
    );
    await openDialog();
    await userEvent.type(screen.getByLabelText("확인 문구"), "탈퇴");
    await userEvent.click(screen.getByRole("button", { name: "탈퇴하기" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("탈퇴하지 못했어요");
    expect(push).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("취소하면 아무것도 호출하지 않는다", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await openDialog();
    await userEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
