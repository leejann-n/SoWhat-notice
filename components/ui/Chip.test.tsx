import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "./Chip";

describe("Chip", () => {
  it("누를 수 없는 칩은 버튼이 아니다", () => {
    render(<Chip>마감</Chip>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("마감")).toHaveClass("rounded-full");
  });

  it("누를 수 있는 칩은 aria-pressed로 선택 상태를 알리고 키보드로 켜고 끈다", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Chip selected onClick={onClick}>할 일</Chip>);
    const chip = screen.getByRole("button", { name: "할 일" });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(chip).toHaveClass("bg-ink");
    expect(chip.className).toContain("focus-visible:outline");
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledOnce();
  });
});
