import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Mascot } from "./Mascot";

describe("Mascot", () => {
  it("DESIGN.md 5장의 SVG를 그대로 쓰고 높이는 너비의 2/3다", () => {
    const { container } = render(<Mascot size={120} />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("viewBox", "0 0 120 80");
    expect(svg).toHaveAttribute("width", "120");
    expect(svg).toHaveAttribute("height", "80");
    expect(container.innerHTML).toContain('d="M4 66 Q18 58 34 56"');
    expect(container.innerHTML).toContain('fill="#D4F75C"');
    expect(container.innerHTML).toContain("rotate(-30 70 40)");
  });

  it("size는 너비, 높이는 2/3로 반올림", () => {
    const { container } = render(<Mascot size={50} />);
    expect(container.querySelector("svg")).toHaveAttribute("height", "33");
  });

  it("animate면 움직이는 클래스, 아니면 정지", () => {
    const { container, rerender } = render(<Mascot />);
    expect(container.querySelector("svg")).not.toHaveClass("animate-mascot");
    rerender(<Mascot animate />);
    expect(container.querySelector("svg")).toHaveClass("animate-mascot");
  });

  it("title이 있으면 그림 역할, 없으면 장식이라 숨긴다", () => {
    const { rerender } = render(<Mascot title="쭉이" />);
    expect(screen.getByRole("img", { name: "쭉이" })).toBeInTheDocument();
    rerender(<Mascot />);
    expect(screen.queryByRole("img")).toBeNull();
  });
});
