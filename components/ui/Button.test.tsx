import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("기본은 알약형 ink 버튼이고 type=button이다", () => {
    render(<Button>쭉 정리하기</Button>);
    const button = screen.getByRole("button", { name: "쭉 정리하기" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("bg-ink", "rounded-full");
    expect(button.className).not.toMatch(/bg-lime/); // 버튼 배경에 라임 금지
  });

  it.each([
    ["line", "border-line-2"],
    ["text", "bg-transparent"],
  ] as const)("%s 변형", (variant, cls) => {
    render(<Button variant={variant}>확인</Button>);
    expect(screen.getByRole("button")).toHaveClass(cls);
  });

  it("키보드(Tab → Enter·Space)로 누르고 포커스 표시가 있다", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>누르기</Button>);
    await user.tab();
    const button = screen.getByRole("button");
    expect(button).toHaveFocus();
    expect(button.className).toContain("focus-visible:outline");
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("비활성이면 눌려도 아무 일이 없고 aria-label을 받는다", async () => {
    const onClick = vi.fn();
    render(<Button disabled aria-label="닫기" onClick={onClick}>×</Button>);
    await userEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
