import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TypeLabel } from "./TypeLabel";

describe("TypeLabel", () => {
  it.each([
    ["deadline", "마감", "text-deadline-t", "bg-deadline-s"],
    ["todo", "할 일", "text-todo-t", "bg-todo-s"],
    ["risk", "놓치면", "text-risk-t", "bg-risk-s"],
    ["dont", "금지", "text-dont-t", "bg-dont-s"],
  ] as const)("%s는 색과 글자 라벨로 구분한다", (type, label, text, bg) => {
    render(<TypeLabel type={type} />);
    const el = screen.getByText(label).closest("[data-type]")!;
    expect(el).toHaveAttribute("data-type", type);
    expect(el).toHaveClass(text, bg, "rounded-full");
  });

  it("아이콘은 보조기기에서 숨긴다", () => {
    const { container } = render(<TypeLabel type="risk" />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
