import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { User } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "./AccountMenu";
import { AuthProvider, useAuth } from "./AuthProvider";
import { LoginModal } from "./LoginModal";

const auth = {
  signInWithOAuth: vi.fn(),
  signInWithOtp: vi.fn(),
  signOut: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
};
vi.mock("@/lib/supabase/client", () => ({
  isSupabaseConfigured: () => true,
  getBrowserClient: () => ({ auth }),
}));
vi.mock("@/lib/store", () => ({
  setActiveUser: vi.fn(),
  markAuthReady: vi.fn(),
  getLocalRepository: () => ({ list: async () => ({ notices: [], recovered: false }) }),
  getRepository: () => ({}),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

const member = { id: "u1", email: "kim@example.com", user_metadata: { name: "김재은" } } as unknown as User;

function session(user: User | null) {
  auth.getSession.mockResolvedValue({ data: { session: user ? { user } : null } });
}

beforeEach(() => {
  localStorage.clear();
  auth.signInWithOAuth.mockResolvedValue({ error: null });
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({});
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  session(null);
});
afterEach(() => vi.clearAllMocks());

describe("LoginModal (7.8)", () => {
  it("문구와 버튼 3개, 구글이 맨 위", () => {
    render(<LoginModal onClose={() => {}} />);
    expect(screen.getByText("어디서든 이어서 보려면")).toBeInTheDocument();
    const names = screen.getAllByRole("button").map((b) => b.textContent);
    expect(names.indexOf("G구글로 계속하기")).toBe(0);
    expect(names).toEqual(expect.arrayContaining(["이메일로 계속하기", "로그인 없이 둘러보기"]));
  });

  it("개인정보처리방침 링크가 모든 단계에서 보이고, 새 탭으로 열린다", async () => {
    render(<LoginModal onClose={() => {}} />);
    const link = () => screen.getByRole("link", { name: "개인정보처리방침" });
    expect(link()).toHaveAttribute("href", "/privacy");
    expect(link()).toHaveAttribute("target", "_blank");
    expect(link()).toHaveAttribute("rel", expect.stringContaining("noopener"));

    await userEvent.click(screen.getByRole("button", { name: /이메일로 계속하기/ }));
    expect(link()).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("이메일"), "kim@example.com");
    await userEvent.click(screen.getByRole("button", { name: "로그인 링크 받기" }));
    await screen.findByText("메일을 보냈어요");
    expect(link()).toBeInTheDocument();
  });

  it("구글 로그인은 돌아올 주소만 넘기고 캘린더 권한을 요청하지 않는다", async () => {
    render(<LoginModal onClose={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /구글로 계속하기/ }));
    expect(auth.signInWithOAuth).toHaveBeenCalledTimes(1);
    const arg = auth.signInWithOAuth.mock.calls[0][0];
    expect(arg.provider).toBe("google");
    expect(arg.options.redirectTo).toContain("/auth/callback?next=");
    expect(JSON.stringify(arg)).not.toMatch(/calendar|scopes/i);
  });

  it("이메일: 잘못된 주소는 보내지 않고, 올바르면 매직 링크를 보낸다", async () => {
    render(<LoginModal onClose={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /이메일로 계속하기/ }));
    await userEvent.type(screen.getByLabelText("이메일"), "nope");
    await userEvent.click(screen.getByRole("button", { name: "로그인 링크 받기" }));
    expect(screen.getByRole("alert")).toHaveTextContent("이메일 주소를 확인해 주세요");
    expect(auth.signInWithOtp).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText("이메일"));
    await userEvent.type(screen.getByLabelText("이메일"), "kim@example.com");
    await userEvent.click(screen.getByRole("button", { name: "로그인 링크 받기" }));
    expect(auth.signInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({ email: "kim@example.com" }),
    );
    expect(await screen.findByText("메일을 보냈어요")).toBeInTheDocument();
  });

  it("메일 발송이 한도에 걸리면 구글을 안내한다", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { status: 429 } });
    render(<LoginModal onClose={() => {}} startWithEmail />);
    await userEvent.type(screen.getByLabelText("이메일"), "kim@example.com");
    await userEvent.click(screen.getByRole("button", { name: "로그인 링크 받기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("구글로 계속해 주세요");
  });

  it("[로그인 없이 둘러보기]는 창만 닫는다", async () => {
    const onClose = vi.fn();
    render(<LoginModal onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "로그인 없이 둘러보기" }));
    expect(onClose).toHaveBeenCalled();
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });
});

describe("AccountMenu (헤더)", () => {
  it("비로그인이면 [로그인]이 보이고 누르면 로그인 창이 열린다", async () => {
    render(<AuthProvider><AccountMenu /></AuthProvider>);
    await userEvent.click(await screen.findByRole("button", { name: "로그인" }));
    expect(await screen.findByRole("dialog", { name: "어디서든 이어서 보려면" })).toBeInTheDocument();
  });

  it("로그인하면 이니셜 아바타와 메뉴(설정, 로그아웃)", async () => {
    session(member);
    render(<AuthProvider><AccountMenu /></AuthProvider>);
    const avatar = await screen.findByRole("button", { name: "내 계정 메뉴" });
    expect(avatar).toHaveTextContent("김");
    await userEvent.click(avatar);
    expect(screen.getByRole("menuitem", { name: "설정" })).toHaveAttribute("href", "/settings");
    await userEvent.click(screen.getByRole("menuitem", { name: "로그아웃" }));
    expect(auth.signOut).toHaveBeenCalled();
  });
});

describe("requireLogin (캘린더 동기화·공유 게이트, D44)", () => {
  function Probe() {
    const { requireLogin } = useAuth();
    return <button onClick={() => (document.title = String(requireLogin("공유하려면 로그인이 필요해요")))}>누르기</button>;
  }

  it("비로그인이면 false와 함께 이유가 적힌 로그인 창을 연다", async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await userEvent.click(await screen.findByRole("button", { name: "누르기" }));
    expect(document.title).toBe("false");
    expect(await screen.findByText("공유하려면 로그인이 필요해요")).toBeInTheDocument();
  });

  it("로그인 상태면 true이고 창은 열리지 않는다", async () => {
    session(member);
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    await userEvent.click(await screen.findByRole("button", { name: "누르기" }));
    expect(document.title).toBe("true");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("로그인 결과 알림 (FR-25 예외)", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("링크가 만료되면 문구와 함께 이메일 입력으로 열리고 주소에서 login이 지워진다", async () => {
    window.history.replaceState(null, "", "/ask?login=expired");
    render(<AuthProvider><p>화면</p></AuthProvider>);
    expect(await screen.findByText("링크가 만료됐어요. 다시 보내 드릴까요?")).toBeInTheDocument();
    expect(screen.getByLabelText("이메일")).toBeInTheDocument();
    expect(window.location.search).toBe("");
    expect(window.location.pathname).toBe("/ask");
  });

  it("구글 취소는 창 없이 안내만, 화면은 그대로", async () => {
    window.history.replaceState(null, "", "/?login=cancelled");
    render(<AuthProvider><p>화면</p></AuthProvider>);
    expect(await screen.findByText("화면")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem("sowhat:flash")).toBe("로그인을 취소했어요. 저장한 공지는 그대로예요");
  });
});

describe("진단 기록: 로그인 풀림 조사용 (FR-12)", () => {
  type Handler = (event: string, session: unknown) => void;
  let emit: Handler;
  const log = () => JSON.parse(localStorage.getItem("sw-auth-diag:log") ?? "[]") as Record<string, unknown>[];

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "abc1234-9fK2xQ");
    auth.onAuthStateChange.mockImplementation((handler: Handler) => {
      emit = handler;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    document.cookie.split(";").forEach((c) => (document.cookie = `${c.split("=")[0].trim()}=; max-age=0; path=/`));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("onAuthStateChange의 모든 이벤트를 쿠키 수·빌드 id와 함께 남기고, 세션 내용은 남기지 않는다", async () => {
    document.cookie = "sb-x-auth-token.0=aaa; path=/";
    document.cookie = "sb-x-auth-token.1=bbb; path=/";
    render(<AuthProvider><p>화면</p></AuthProvider>);
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    const secret = { access_token: "SECRET-TOKEN", user: member };
    for (const event of ["INITIAL_SESSION", "SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED", "SIGNED_OUT"]) emit(event, event === "SIGNED_OUT" ? null : secret);
    const entries = log().filter((e) => e.kind === "auth_event");
    expect(entries.map((e) => e.event)).toEqual(["INITIAL_SESSION", "SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED", "SIGNED_OUT"]);
    expect(entries[0]).toMatchObject({ cookies: 2, build: "abc1234-9fK2xQ", hasSession: true });
    expect(entries[4]).toMatchObject({ hasSession: false });
    const stored = localStorage.getItem("sw-auth-diag:log")! + localStorage.getItem("sw-auth-diag:last")!;
    expect(stored).not.toContain("SECRET-TOKEN");
    expect(stored).not.toContain("kim@example.com");
    expect(stored).not.toContain("u1");
  });

  it("이벤트를 남겨도 화면의 로그인 상태 처리는 그대로다", async () => {
    render(<AuthProvider><AccountMenu /></AuthProvider>);
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    emit("SIGNED_IN", { user: member });
    expect(await screen.findByRole("button", { name: "내 계정 메뉴" })).toBeInTheDocument();
  });

  it("[로그아웃] 버튼 뒤의 SIGNED_OUT은 사용자가 누른 것으로, 그냥 온 SIGNED_OUT은 아닌 것으로 남긴다", async () => {
    session(member);
    auth.signOut.mockImplementation(async () => {
      emit("SIGNED_OUT", null);
      return {};
    });
    render(<AuthProvider><AccountMenu /></AuthProvider>);
    await userEvent.click(await screen.findByRole("button", { name: "내 계정 메뉴" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "로그아웃" }));
    await waitFor(() => expect(log().some((e) => e.event === "SIGNED_OUT")).toBe(true));
    expect(log().find((e) => e.event === "SIGNED_OUT")).toMatchObject({ userInitiated: true });
    expect(log().find((e) => e.event === "SIGNED_OUT")).not.toHaveProperty("refresh");

    localStorage.clear();
    emit("SIGNED_OUT", null);
    expect(log().find((e) => e.event === "SIGNED_OUT")).toMatchObject({ userInitiated: false });
  });

  it("페이지를 열 때 직전 방문에는 쿠키가 있었는데 지금 0개면 '쿠키 사라짐'을 남긴다", async () => {
    localStorage.setItem("sw-auth-diag:last", JSON.stringify({ cookies: 4, at: "2026-12-11T00:21:00.000Z", build: "old1234-aaaaaa" }));
    render(<AuthProvider><p>화면</p></AuthProvider>);
    await waitFor(() => expect(log().some((e) => e.kind === "page_load_cookies_lost")).toBe(true));
    expect(log().find((e) => e.kind === "page_load_cookies_lost")).toMatchObject({ cookies: 0, prev: { cookies: 4, build: "old1234-aaaaaa" } });
  });
});
