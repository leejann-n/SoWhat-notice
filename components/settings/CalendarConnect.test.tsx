import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { CalendarConnect } from "./CalendarConnect";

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
vi.mock("@/lib/store/supabaseDb", () => ({ createSupabaseDb: () => ({}) }));

const user = { id: "u1", email: "kim@example.com", user_metadata: {} } as unknown as User;
const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
const base = { available: true, connected: false, state: "idle", lastSyncedAt: null, count: 0, reminders: ["30m"] };

let status: Record<string, unknown>;
let syncAnswer: Record<string, unknown> = { status: "ok", count: 4 };
const calls: { url: string; body?: unknown }[] = [];
const respond = (body: unknown, ok = true) => Promise.resolve(new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));

beforeEach(() => {
  signedIn = user;
  status = { ...base };
  syncAnswer = { status: "ok", count: 4 };
  calls.length = 0;
  localStorage.clear();
  window.history.replaceState(null, "", "/settings");
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url === "/api/calendar/status") return respond(status);
      if (url === "/api/calendar/sync") return respond(syncAnswer);
      if (url === "/api/calendar/reminders") return respond({ reminders: [] });
      if (url === "/api/calendar/disconnect") {
        status = { ...base }; // 해제하면 서버 상태도 미연결이 된다
        return respond({ ok: true, calendarDeleted: true });
      }
      return respond({}, false);
    }),
  );
});

const renderIt = () => render(<AuthProvider><CalendarConnect /></AuthProvider>);
const posted = (url: string) => calls.filter((c) => c.url === url);

describe("구글 캘린더 자동 동기화 (FR-30)", () => {
  it("비로그인: 로그인 모달을 열고 서버에는 아무것도 묻지 않는다", async () => {
    signedIn = null;
    renderIt();
    await userEvent.click(await screen.findByRole("button", { name: "로그인하고 연결하기" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it("미연결: 경고 화면 안내와 [구글 캘린더 연결] 링크", async () => {
    renderIt();
    const link = await screen.findByRole("link", { name: "구글 캘린더 연결" });
    expect(link).toHaveAttribute("href", "/api/calendar/connect");
    expect(screen.getByText(/Google에서 확인하지 않은 앱.*\[고급\] → \[이동\]을 눌러 진행해 주세요/)).toBeInTheDocument();
  });

  it("서버 설정이 없으면 '관리자 설정이 필요해요'와 빠진 설정 이름을 보여 주고 연결 링크는 숨긴다", async () => {
    status = { ...base, available: false, missing: ["GOOGLE_CLIENT_ID", "TOKEN_ENCRYPTION_KEY(형식 오류)"] };
    renderIt();
    const notice = await screen.findByTestId("gcal-admin-notice");
    expect(notice).toHaveTextContent("관리자 설정이 필요해요");
    expect(notice).toHaveTextContent("빠진 설정: GOOGLE_CLIENT_ID, TOKEN_ENCRYPTION_KEY(형식 오류)");
    expect(screen.queryByRole("link", { name: "구글 캘린더 연결" })).toBeNull();
  });

  it("연결 안 됨(서버 설정은 있음)은 관리자 문구 없이 [구글 캘린더 연결]만 보인다 — 두 경우가 구분된다", async () => {
    renderIt();
    expect(await screen.findByRole("link", { name: "구글 캘린더 연결" })).toBeInTheDocument();
    expect(screen.queryByTestId("gcal-admin-notice")).toBeNull();
    expect(screen.queryByText(/관리자 설정이 필요해요/)).toBeNull();
  });

  it("연결돼 있어도 서버 설정이 없으면 상태와 함께 관리자 문구를 보여 주고, 화면을 열어도 동기화를 시도하지 않는다", async () => {
    status = { ...base, available: false, missing: ["TOKEN_ENCRYPTION_KEY"], connected: true, state: "idle" };
    renderIt();
    expect(await screen.findByTestId("gcal-admin-notice")).toBeInTheDocument();
    expect(screen.getByTestId("gcal-status")).toBeInTheDocument();
    expect(posted("/api/calendar/sync")).toHaveLength(0);
  });

  it("[지금 동기화]가 unavailable로 돌아오면 관리자 문구를 보여 주고 연결 표시는 지우지 않는다", async () => {
    status = { ...base, connected: true, state: "ok", lastSyncedAt: iso(1), count: 1 };
    localStorage.setItem("sowhat:gcal", "1");
    renderIt();
    syncAnswer = { status: "unavailable" };
    await userEvent.click(await screen.findByRole("button", { name: "지금 동기화" }));
    expect(await screen.findByRole("status")).toHaveTextContent("관리자 설정이 필요해요");
    expect(localStorage.getItem("sowhat:gcal")).toBe("1");
  });

  it("거절하고 돌아오면(?calendar=denied) 구독 링크를 안내하고 주소에서 표시를 지운다", async () => {
    window.history.replaceState(null, "", "/settings?calendar=denied");
    renderIt();
    expect(await screen.findByText(/구독 링크로도 마감을 캘린더에 넣을 수 있어요/)).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("방금 연결하고 돌아오면(?calendar=connected) 바로 동기화하고 상태를 보여 준다", async () => {
    window.history.replaceState(null, "", "/settings?calendar=connected");
    status = { ...base, connected: true, state: "ok", lastSyncedAt: iso(0), count: 4 };
    renderIt();
    await waitFor(() => expect(posted("/api/calendar/sync")).toHaveLength(1));
    expect(await screen.findByTestId("gcal-status")).toHaveTextContent("마감 4개 동기화됨 · 방금 전");
    expect(localStorage.getItem("sowhat:gcal")).toBe("1");
  });

  it("연결됨·정상이면 상태만 보여 주고 이 화면을 연다고 동기화하지는 않는다", async () => {
    status = { ...base, connected: true, state: "ok", lastSyncedAt: iso(5), count: 3 };
    renderIt();
    expect(await screen.findByTestId("gcal-status")).toHaveTextContent("마감 3개 동기화됨 · 5분 전");
    expect(posted("/api/calendar/sync")).toHaveLength(0);
  });

  it("지난 동기화가 실패했으면 화면을 열 때 다시 시도한다", async () => {
    status = { ...base, connected: true, state: "error", count: 3 };
    renderIt();
    await waitFor(() => expect(posted("/api/calendar/sync")).toHaveLength(1));
  });

  it("권한이 끊겼으면 [다시 연결]을 보여 주고 자동으로 동기화하지 않는다", async () => {
    status = { ...base, connected: true, state: "reconnect" };
    renderIt();
    expect(await screen.findByRole("link", { name: "다시 연결" })).toHaveAttribute("href", "/api/calendar/connect");
    expect(screen.getByTestId("gcal-status")).toHaveTextContent("다시 연결해 주세요");
    expect(posted("/api/calendar/sync")).toHaveLength(0);
  });

  it("알림 체크를 바꾸면 선택을 서버에 보낸다 (30분 전 기본, 하루 전 선택)", async () => {
    status = { ...base, connected: true, state: "ok", lastSyncedAt: iso(1), count: 1 };
    renderIt();
    const day = await screen.findByRole("checkbox", { name: "마감 하루 전" });
    expect(screen.getByRole("checkbox", { name: "마감 30분 전" })).toBeChecked();
    expect(day).not.toBeChecked();
    await userEvent.click(day);
    await waitFor(() => expect(posted("/api/calendar/reminders")).toHaveLength(1));
    expect(posted("/api/calendar/reminders")[0].body).toEqual({ reminders: ["30m", "1d"] });
  });

  it("[연결 해제]는 확인을 거치고, 캘린더 삭제 선택을 함께 보낸다. 취소하면 아무것도 안 한다", async () => {
    status = { ...base, connected: true, state: "ok", lastSyncedAt: iso(1), count: 1 };
    renderIt();
    await userEvent.click(await screen.findByRole("button", { name: "연결 해제" }));
    await userEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(posted("/api/calendar/disconnect")).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "연결 해제" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "전용 캘린더와 일정도 지우기" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "연결 해제" }));
    await waitFor(() => expect(posted("/api/calendar/disconnect")).toHaveLength(1));
    expect(posted("/api/calendar/disconnect")[0].body).toEqual({ deleteCalendar: true });
    expect(await screen.findByText("연결을 해제했어요")).toBeInTheDocument();
    expect(localStorage.getItem("sowhat:gcal")).toBeNull();
  });
});
