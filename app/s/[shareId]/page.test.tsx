import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const load = vi.fn();
const getUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ getServerClient: async () => ({ auth: { getUser } }) }));
vi.mock("@/lib/server/share", () => ({ loadSharedNotice: (...a: unknown[]) => load(...a) }));
vi.mock("@/lib/server/supabaseAdmin", () => ({ getAdminClient: () => ({ marker: "admin" }) }));
vi.mock("@/components/share/SharedNotice", () => ({
  SharedNotice: ({ notice, ownNoticeId }: { notice: { title: string }; ownNoticeId?: string }) => (
    <p>공유 화면: {notice.title} / own={ownNoticeId ?? "none"}</p>
  ),
}));
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

import SharedPage, { metadata } from "./page";
import SharedGone from "./not-found";

const call = (shareId: string) => SharedPage({ params: Promise.resolve({ shareId }) });

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: null } });
});
const ok = { status: "ok", notice: { title: "특강 안내" }, expiresAt: "2027-01-01T00:00:00.000Z", noticeId: "n1", ownerId: "u1" };

describe("/s/[shareId] 페이지 (FR-32)", () => {
  it("유효한 링크면 서비스 키 클라이언트로 읽은 공지를 화면에 넘긴다", async () => {
    load.mockResolvedValue(ok);
    render(await call("V1StGXR8_Z5jdHi6B-myT"));
    expect(screen.getByText("공유 화면: 특강 안내 / own=none")).toBeInTheDocument();
    expect(load).toHaveBeenCalledWith({ marker: "admin" }, "V1StGXR8_Z5jdHi6B-myT", expect.any(Date));
  });
  it("주인이 열면 자기 공지 id를 화면에 넘긴다(다른 사람·비로그인에게는 넘기지 않는다)", async () => {
    load.mockResolvedValue(ok);
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    render(await call("V1StGXR8_Z5jdHi6B-myT"));
    expect(screen.getByText(/own=n1/)).toBeInTheDocument();
  });
  it("다른 로그인 사용자는 주인이 아니다", async () => {
    load.mockResolvedValue(ok);
    getUser.mockResolvedValue({ data: { user: { id: "someone-else" } } });
    render(await call("V1StGXR8_Z5jdHi6B-myT"));
    expect(screen.getByText(/own=none/)).toBeInTheDocument();
  });
  it("로그인 확인이 실패해도 공유 화면은 그대로 열린다", async () => {
    load.mockResolvedValue(ok);
    getUser.mockRejectedValue(new Error("auth down"));
    render(await call("V1StGXR8_Z5jdHi6B-myT"));
    expect(screen.getByText(/own=none/)).toBeInTheDocument();
  });
  it("없는 링크·만료·중지는 not-found로 보낸다", async () => {
    load.mockResolvedValue({ status: "gone" });
    await expect(call("V1StGXR8_Z5jdHi6B-myT")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });
  it("DB 오류는 없는 링크로 착각하지 않고 잠시 후 다시 열라고 안내한다", async () => {
    load.mockRejectedValue(new Error("db"));
    render(await call("V1StGXR8_Z5jdHi6B-myT"));
    expect(screen.getByText("지금은 불러오지 못했어요")).toBeInTheDocument();
    expect(notFound).not.toHaveBeenCalled();
  });
  it("검색 제외·주소 비노출 설정이 있다", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe("no-referrer");
  });
  it("없는 링크 화면: '사라졌거나 잘못된 링크예요'", () => {
    render(<SharedGone />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("사라졌거나 잘못된 링크예요");
    expect(screen.getByRole("img", { name: "쭉이" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "홈으로" })).toHaveAttribute("href", "/");
  });
});
