import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { CalendarSubscribe } from "./CalendarSubscribe";

let signedIn: User | null = null;
vi.mock("@/lib/supabase/client", () => ({
  isSupabaseConfigured: () => true,
  getBrowserClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: signedIn ? { user: signedIn } : null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: async () => ({}),
    },
  }),
}));
const getOrCreate = vi.fn();
const regenerate = vi.fn();
vi.mock("@/lib/store/calendarLink", () => ({
  getOrCreateIcsToken: (...args: unknown[]) => getOrCreate(...args),
  regenerateIcsToken: (...args: unknown[]) => regenerate(...args),
}));
vi.mock("@/lib/store/supabaseDb", () => ({ createSupabaseDb: () => ({}) }));

const user = { id: "u1", email: "kim@example.com", user_metadata: {} } as unknown as User;
const OLD = "o".repeat(32);
const NEW = "n".repeat(32);
const writeText = vi.fn().mockResolvedValue(undefined);

beforeEach(() => {
  vi.clearAllMocks();
  signedIn = null;
  getOrCreate.mockResolvedValue(OLD);
  regenerate.mockResolvedValue(NEW);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});

const renderIt = () => render(<AuthProvider><CalendarSubscribe /></AuthProvider>);

describe("캘린더 구독 (FR-31)", () => {
  it("비로그인: 주소를 만들지 않고 로그인 모달을 연다 (requireLogin)", async () => {
    renderIt();
    await userEvent.click(await screen.findByRole("button", { name: "로그인하고 링크 만들기" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(getOrCreate).not.toHaveBeenCalled();
    expect(screen.queryByTestId("feed-url")).toBeNull();
  });

  it("로그인: 주소·webcal 링크를 보여 주고 즉시 반영 안내가 있다", async () => {
    signedIn = user;
    renderIt();
    expect(await screen.findByTestId("feed-url")).toHaveTextContent(`/cal/${OLD}.ics`);
    expect(getOrCreate).toHaveBeenCalledWith(expect.anything(), "u1");
    const link = screen.getByRole("link", { name: "애플 캘린더에 추가" });
    expect(link.getAttribute("href")).toBe(`webcal://${window.location.host}/cal/${OLD}.ics`);
    expect(screen.getByText(/바로\s*반영되지 않을 수 있어요/)).toBeInTheDocument();
  });

  it("[구독 링크 복사]는 https 주소를 복사한다", async () => {
    signedIn = user;
    renderIt();
    await userEvent.click(await screen.findByRole("button", { name: "구독 링크 복사" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/cal/${OLD}.ics`));
    expect(await screen.findByRole("status")).toHaveTextContent("복사했어요");
  });

  it("[링크 다시 만들기]는 확인 뒤에 새 주소로 바꾼다. 취소하면 그대로", async () => {
    signedIn = user;
    renderIt();
    await userEvent.click(await screen.findByRole("button", { name: "링크 다시 만들기" }));
    await userEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(regenerate).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "링크 다시 만들기" }));
    await userEvent.click(screen.getByRole("button", { name: "다시 만들기" }));
    await waitFor(() => expect(screen.getByTestId("feed-url")).toHaveTextContent(`/cal/${NEW}.ics`));
    expect(screen.getByRole("status")).toHaveTextContent("이전 링크는 더 이상");
  });

  it("주소를 못 불러오면 안내한다", async () => {
    signedIn = user;
    getOrCreate.mockRejectedValue(new Error("x"));
    renderIt();
    expect(await screen.findByRole("alert")).toHaveTextContent("구독 주소를 불러오지 못했어요");
  });
});
