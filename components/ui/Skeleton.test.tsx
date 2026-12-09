import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { Skeleton } from "./Skeleton";

describe("Skeleton", () => {
  it("장식이라 보조기기에서 숨긴다", () => {
    const { container } = render(<Skeleton className="h-4 w-20" />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container.firstElementChild).toHaveClass("h-4", "w-20", "animate-pulse");
  });
});

describe("EmptyState", () => {
  it("쭉이와 제목·설명·행동을 보여 준다", async () => {
    const onClick = vi.fn();
    render(
      <EmptyState
        title="던진 공지가 없어요"
        description="공지를 던지면 쭉이가 정리해 줘요"
        action={<Button onClick={onClick}>＋ 던지기</Button>}
      />,
    );
    expect(screen.getByRole("heading", { name: "던진 공지가 없어요" })).toBeInTheDocument();
    expect(screen.getByText("공지를 던지면 쭉이가 정리해 줘요")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "＋ 던지기" }));
    expect(onClick).toHaveBeenCalled();
  });
});
