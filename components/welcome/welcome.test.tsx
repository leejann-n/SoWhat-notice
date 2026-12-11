import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLocalRepository } from "@/lib/store";
import { makeNotice } from "@/lib/store/fixtures";
import WelcomePage from "@/app/welcome/page";
import { WelcomeActions } from "./WelcomeActions";
import { WelcomeLogin } from "./WelcomeLogin";
import { WelcomeGate } from "./WelcomeGate";

const replace = vi.fn();
const openLogin = vi.fn();
let authUser: { id: string } | null = null;
vi.mock("@/components/auth/AuthProvider", () => ({ useAuth: () => ({ user: authUser, openLogin }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...rest }: { href: string; children: React.ReactNode; prefetch?: boolean } & React.ComponentProps<"a">) => (
    <a href={href} data-prefetch={String(prefetch)} {...rest}>{children}</a>
  ),
}));

const clearCookies = () => document.cookie.split(";").forEach((c) => (document.cookie = `${c.split("=")[0].trim()}=; max-age=0; path=/`));

beforeEach(() => {
  vi.clearAllMocks();
  authUser = null;
  localStorage.clear();
  clearCookies();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd1234.supabase.co");
});

describe("/welcome 페이지", () => {
  it("h1이 서버가 그린 HTML에 그대로 있다(자바스크립트 없이 읽히는 글자): 한 줄 소개", () => {
    render(<WelcomePage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("긴 공지, 쭉이가 해야 할 것만 뽑아 줘요");
  });

  it("쭉이, 시연 그림, 두 버튼이 있다. main에 skip link 목적지가 있다", () => {
    const { container } = render(<WelcomePage />);
    expect(container.querySelector("main#main-content")).not.toBeNull();
    expect(screen.getAllByRole("img").length).toBeGreaterThanOrEqual(2); // 쭉이 + 시연
    expect(screen.getByRole("link", { name: "예시로 바로 해 보기" })).toHaveAttribute("href", "/new?example=b");
    expect(screen.getByRole("link", { name: "내 공지 추가하기" })).toHaveAttribute("href", "/new");
  });

  it("h1은 애니메이션 대상이 아니다(첫 화면에 바로 그려진다)", () => {
    const { container } = render(<WelcomePage />);
    const h1 = container.querySelector("h1")!;
    expect(h1.closest(".welcome-card, .welcome-paint")).toBeNull();
    expect(h1.className).not.toMatch(/animate|opacity-0|invisible|hidden/);
  });
});

describe("WelcomeActions", () => {
  it("[예시로 바로 해 보기]를 누르면 sw_seen을 심는다", async () => {
    render(<WelcomeActions />);
    const link = screen.getByRole("link", { name: "예시로 바로 해 보기" });
    link.addEventListener("click", (e) => e.preventDefault()); // jsdom에서 이동하지 않게
    await userEvent.click(link);
    expect(document.cookie).toContain("sw_seen=1");
  });
  it("[내 공지 추가하기]를 눌러도 심는다", async () => {
    render(<WelcomeActions />);
    const link = screen.getByRole("link", { name: "내 공지 추가하기" });
    link.addEventListener("click", (e) => e.preventDefault());
    await userEvent.click(link);
    expect(document.cookie).toContain("sw_seen=1");
  });
  it("버튼 모양이다(주 버튼은 ink, 라임 배경 아님)", () => {
    render(<WelcomeActions />);
    expect(screen.getByRole("link", { name: "예시로 바로 해 보기" }).className).toContain("bg-ink");
    expect(screen.getByRole("link", { name: "예시로 바로 해 보기" }).className).not.toContain("bg-lime");
  });
});

describe("WelcomeGate: 처음 온 사람만 소개를 본다", () => {
  it("처음 온 비로그인 사용자는 그대로 둔다(이동·쿠키 없음)", async () => {
    render(<WelcomeGate />);
    await new Promise((r) => setTimeout(r, 30));
    expect(replace).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain("sw_seen");
  });
  it("로그인 쿠키가 있으면 sw_seen을 심고 바로 홈으로 간다", async () => {
    document.cookie = "sb-abcd1234-auth-token=base64-x; path=/";
    render(<WelcomeGate />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(document.cookie).toContain("sw_seen=1");
  });
  it("이미 공지를 추가해 본 적이 있으면(저장된 공지) 홈으로 간다", async () => {
    await getLocalRepository().save(makeNotice("a"));
    render(<WelcomeGate />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(document.cookie).toContain("sw_seen=1");
  });
  it("아무것도 그리지 않는다", () => {
    const { container } = render(<WelcomeGate />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("WelcomeGate: 다시 보기(?tour=1) (D56)", () => {
  const openTour = () => window.history.pushState(null, "", "/welcome?tour=1");
  afterEach(() => window.history.pushState(null, "", "/"));

  it("로그인 쿠키가 있어도 홈으로 돌려보내지 않는다(쿠키도 건드리지 않는다)", async () => {
    openTour();
    document.cookie = "sb-abcd1234-auth-token=base64-x; path=/";
    render(<WelcomeGate />);
    await new Promise((r) => setTimeout(r, 30));
    expect(replace).not.toHaveBeenCalled();
    expect(document.cookie).not.toContain("sw_seen");
  });
  it("저장된 공지가 있어도 돌려보내지 않는다", async () => {
    openTour();
    await getLocalRepository().save(makeNotice("a"));
    render(<WelcomeGate />);
    await new Promise((r) => setTimeout(r, 30));
    expect(replace).not.toHaveBeenCalled();
  });
  it("이미 로그인한 사람이 열어도(세션이 늦게 도착해도) 돌려보내지 않는다", async () => {
    openTour();
    const { rerender } = render(<WelcomeGate />);
    authUser = { id: "u1" };
    rerender(<WelcomeGate />);
    await new Promise((r) => setTimeout(r, 30));
    expect(replace).not.toHaveBeenCalled();
  });
  it("이 화면에서 [로그인]을 눌러 로그인하면 홈으로 보낸다", async () => {
    openTour();
    const { rerender } = render(
      <>
        <WelcomeLogin />
        <WelcomeGate />
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: /로그인/ }));
    authUser = { id: "u1" };
    rerender(
      <>
        <WelcomeLogin />
        <WelcomeGate />
      </>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });
  it("tour=1이 아니면(다른 값이면) 예전처럼 돌려보낸다", async () => {
    window.history.pushState(null, "", "/welcome?tour=0");
    document.cookie = "sb-abcd1234-auth-token=base64-x; path=/";
    render(<WelcomeGate />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });
  it("두 버튼과 로그인 링크는 그대로 동작한다", async () => {
    openTour();
    render(<WelcomePage />);
    expect(screen.getByRole("link", { name: "예시로 바로 해 보기" })).toHaveAttribute("href", "/new?example=b");
    expect(screen.getByRole("link", { name: "내 공지 추가하기" })).toHaveAttribute("href", "/new");
    await userEvent.click(screen.getByRole("button", { name: /로그인/ }));
    expect(openLogin).toHaveBeenCalled();
  });
});

describe("소개 화면 로고 (D54)", () => {
  it("두 줄 로고가 하나의 라벨(SoWhat? 그래서 뭐 해?)로 읽히고, 쭉이 위에 있다", () => {
    render(<WelcomePage />);
    const logo = screen.getByRole("img", { name: "SoWhat? 그래서 뭐 해?" });
    const mascot = screen.getByRole("img", { name: "쭉이" });
    expect(logo.compareDocumentPosition(mascot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("윗줄은 크게 'SoWhat?'에서 'What?'만 라임 형광펜, 아랫줄은 작게 회색 '그래서 뭐 해?'", () => {
    const { container } = render(<WelcomePage />);
    const logo = screen.getByRole("img", { name: "SoWhat? 그래서 뭐 해?" });
    const mark = logo.querySelector("mark.marker")!;
    expect(mark).toHaveTextContent("What?");
    expect(mark).toHaveClass("marker-static"); // 칠해지는 움직임 없이 처음부터 칠해진 모습
    expect(mark.parentElement).toHaveTextContent("SoWhat?");
    expect(mark.parentElement!.textContent).toBe("SoWhat?");
    const lines = [...logo.children];
    expect(lines).toHaveLength(2);
    expect(lines[1]).toHaveTextContent("그래서 뭐 해?");
    expect(lines[1].className).toMatch(/text-muted/);
    const size = (el: Element) => Number(/text-\[(\d+)px\]/.exec(el.className)![1]);
    expect(size(lines[0])).toBeGreaterThan(size(lines[1]));
    // 글자 쪽은 스크린 리더가 따로 읽지 않는다(라벨 하나로 읽힌다)
    expect(lines.every((line) => line.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(container.querySelectorAll("mark")).toHaveLength(1);
  });

  it("로고는 제목이 아니다: h1은 한 줄 소개 하나 그대로", () => {
    render(<WelcomePage />);
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("긴 공지, 쭉이가 해야 할 것만 뽑아 줘요");
  });

  it("앱 안 헤더의 한글 워드마크는 그대로다", async () => {
    vi.doMock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ replace }) }));
    const { TopNav } = await import("@/components/home/TopNav");
    render(<TopNav />);
    const home = screen.getByRole("link", { name: "그래서 뭐 해? 홈" });
    expect(home).toHaveTextContent("그래서 뭐 해?");
    expect(home.querySelector("mark")).toHaveTextContent("뭐 해?");
  });
});

describe("WelcomeLogin: 다른 기기에서 쓰던 사람", () => {
  it("버튼 아래 작은 글자 버튼 '이미 쓰고 있어요 · 로그인'이 있고, 누르면 기존 로그인 창을 연다", async () => {
    render(<WelcomeLogin />);
    await userEvent.click(screen.getByRole("button", { name: "이미 쓰고 있어요 · 로그인" }));
    expect(openLogin).toHaveBeenCalledTimes(1);
    expect(typeof openLogin.mock.calls[0][0]).toBe("string"); // 왜 로그인하는지 한 줄
  });

  it("페이지에서 두 버튼보다 뒤에 놓인다", () => {
    render(<WelcomePage />);
    const login = screen.getByRole("button", { name: "이미 쓰고 있어요 · 로그인" });
    const actions = screen.getByRole("link", { name: "내 공지 추가하기" });
    expect(actions.compareDocumentPosition(login) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("로그인하면(이 화면에서 user가 생기면) sw_seen을 심고 홈으로 보낸다", async () => {
    const { rerender } = render(<WelcomeGate />);
    await new Promise((r) => setTimeout(r, 30));
    expect(replace).not.toHaveBeenCalled();
    authUser = { id: "u1" };
    rerender(<WelcomeGate />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(document.cookie).toContain("sw_seen=1");
  });
});
