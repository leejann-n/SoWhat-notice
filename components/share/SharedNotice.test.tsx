import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeItem } from "@/lib/calendar/fixtures";
import { toSharedNotice } from "@/lib/share/rules";
import { SharedNotice } from "./SharedNotice";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
const save = vi.fn();
vi.mock("@/lib/store", () => ({ getRepository: () => ({ save: (...a: unknown[]) => save(...a) }) }));

const rawText = "12월 10일 19시까지 신청서를 내 주세요. 늦으면 참여가 어려워요.";
const shared = toSharedNotice({
  title: "특강 안내",
  rawText,
  noticeDate: "2026-12-09",
  source: "text",
  createdAt: "2026-12-09T00:00:00.000Z",
  items: [
    makeItem({
      id: "t1", type: "todo", text: "신청서 내기", done: true,
      evidence: { quote: "신청서를 내 주세요", start: 14, end: 24 },
      memo: { links: [], facts: [], note: "비밀 메모" },
    }),
    makeItem({
      id: "d1", type: "deadline", text: "신청 마감", due: { date: "2026-12-10", time: "19:00", raw: "19시" },
      evidence: { quote: "12월 10일 19시까지", start: 0, end: 11 },
    }),
    makeItem({ id: "r1", type: "risk", text: "늦으면 참여가 어려워요", evidence: null }),
  ],
});
const FUTURE = new Date(Date.now() + 12 * 86400000).toISOString();

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue(undefined);
});

describe("공유 화면 (FR-32)", () => {
  it("제목·읽기 전용 표시·남은 날짜와 같은 원문·카드를 보여 준다", () => {
    render(<SharedNotice notice={shared} expiresAt={FUTURE} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("특강 안내");
    expect(screen.getByText(/읽기 전용 · 12일 뒤에 사라져요/)).toBeInTheDocument();
    expect(screen.getByTestId("source-text")).toHaveTextContent(rawText);
    const groups = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(groups[0]).toContain("원문"); // 원문 제목
    expect(groups.slice(1).map((g) => g?.replace(/\d+$/, ""))).toEqual(["마감", "할 일", "놓치면"]);
    expect(screen.getByText("신청 마감")).toBeInTheDocument();
    expect(screen.getByText("늦으면 참여가 어려워요")).toBeInTheDocument();
  });

  it("체크할 수 없고(비활성), 완료 표시는 보이지 않으며, 편집·삭제·저장 버튼이 없다", async () => {
    render(<SharedNotice notice={shared} expiresAt={FUTURE} />);
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    for (const box of boxes) {
      expect(box).toBeDisabled();
      expect(box).not.toBeChecked();
      await userEvent.click(box);
      expect(box).not.toBeChecked();
    }
    expect(screen.queryByRole("button", { name: /수정|삭제|저장|추가/ })).toBeNull();
    expect(document.body.textContent).not.toContain("비밀 메모");
  });

  it("[내 목록에 담기]: 새 id의 복사본을 내 저장소에 저장하고 홈으로 간다", async () => {
    render(<SharedNotice notice={shared} expiresAt={FUTURE} />);
    await userEvent.click(screen.getByRole("button", { name: "내 목록에 담기" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    const saved = save.mock.calls[0][0] as { id: string; items: { id: string; done: boolean; memo: { note?: string } }[]; shareId?: string };
    expect(saved.id).toMatch(/^[A-Za-z0-9_-]{10}$/);
    expect(saved.items.map((i) => i.id)).not.toContain("t1");
    expect(saved.items.every((i) => !i.done && !i.memo.note)).toBe(true);
    expect(saved.shareId).toBeUndefined();
    expect(sessionStorage.getItem("sowhat:flash")).toBe("내 목록에 담았어요");
  });

  it("내 공지로 연 링크: [내 목록에 담기] 대신 '내 공지예요 · 열기'만 보인다(중복 공지·일정을 만들지 않는다)", async () => {
    render(<SharedNotice notice={shared} expiresAt={FUTURE} ownNoticeId="n1" />);
    expect(screen.queryByRole("button", { name: "내 목록에 담기" })).toBeNull();
    const link = screen.getByRole("link", { name: "내 공지예요 · 열기" });
    expect(link).toHaveAttribute("href", "/notice/n1");
    expect(save).not.toHaveBeenCalled();
  });

  it("담기에 실패하면 안내하고 다시 누를 수 있다", async () => {
    save.mockRejectedValue(new Error("x"));
    render(<SharedNotice notice={shared} expiresAt={FUTURE} />);
    await userEvent.click(screen.getByRole("button", { name: "내 목록에 담기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("담지 못했어요");
    expect(push).not.toHaveBeenCalled();
    expect(within(document.body).getByRole("button", { name: "내 목록에 담기" })).toBeEnabled();
  });
});
