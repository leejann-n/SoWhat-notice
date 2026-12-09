import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NoteCard } from "./NoteCard";

describe("NoteCard", () => {
  it("제목, 진행률 막대, 라임 테이프", () => {
    const { container } = render(<NoteCard title="12월 과제 안내" done={2} total={4} meta="12/9 던짐" />);
    expect(screen.getByRole("heading", { name: "12월 과제 안내" })).toBeInTheDocument();
    expect(screen.getByText("12/9 던짐")).toBeInTheDocument();
    expect(screen.getByText("2/4")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "12월 과제 안내 진행률" })).toHaveAttribute(
      "aria-valuenow",
      "2",
    );
    const tape = container.querySelector("[data-tape]")!;
    expect(tape).toHaveAttribute("aria-hidden", "true");
    expect(tape).toHaveClass("w-11", "h-3", "-rotate-3");
  });

  it("±1도로 기울인다", () => {
    const { container, rerender } = render(<NoteCard title="a" done={0} total={1} tilt={1} />);
    expect(container.firstElementChild).toHaveClass("rotate-1");
    rerender(<NoteCard title="a" done={0} total={1} tilt={-1} />);
    expect(container.firstElementChild).toHaveClass("-rotate-1");
  });

  it("항목이 없으면 진행률 대신 0/0", () => {
    render(<NoteCard title="빈 공지" done={0} total={0} />);
    expect(screen.getByText("0/0")).toBeInTheDocument();
  });

  it("누를 수 있으면 제목이 버튼이고 키보드로 열린다", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<NoteCard title="열기" done={0} total={1} onOpen={onOpen} />);
    const open = screen.getByRole("button", { name: /열기/ });
    expect(open.className).toContain("focus-visible:outline");
    await user.tab();
    expect(open).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
