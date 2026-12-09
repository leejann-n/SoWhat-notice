import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Stamp } from "./Stamp";

describe("Stamp", () => {
  it("글자와 시각을 보여 주고 -7도로 기울인다", () => {
    render(<Stamp kind="hot" label="D-DAY" time="12:30" />);
    const stamp = screen.getByText("D-DAY").closest("[data-kind]")!;
    expect(stamp).toHaveTextContent("D-DAY 12:30");
    expect(stamp).toHaveClass("-rotate-7", "border-[1.5px]", "font-bold");
  });

  it.each([
    ["hot", ["bg-ink", "text-lime"]],
    ["warn", ["border-deadline", "text-deadline-t"]],
    ["gray", ["border-muted", "text-muted"]],
  ] as const)("%s 색", (kind, classes) => {
    render(<Stamp kind={kind} label="X" />);
    expect(screen.getByText("X").closest("[data-kind]")).toHaveClass(...classes);
  });

  it("pop이 켜지면 쾅 효과 클래스가 붙고, 아니면 붙지 않는다", () => {
    const { rerender } = render(<Stamp kind="gray" label="D-5" />);
    expect(screen.getByText("D-5")).not.toHaveClass("animate-stamp");
    rerender(<Stamp kind="gray" label="D-5" pop />);
    expect(screen.getByText("D-5").closest("[data-kind]")).toHaveClass("animate-stamp");
  });

  it("숫자는 tabular-nums다", () => {
    render(<Stamp kind="warn" label="D-1" />);
    expect(screen.getByText("D-1").closest("[data-kind]")).toHaveClass("tabular-nums");
  });
});
