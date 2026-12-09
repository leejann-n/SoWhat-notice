import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Marker } from "./Marker";

describe("Marker", () => {
  it("형광펜 클래스와 유형 하이라이트 색을 쓴다", () => {
    render(<Marker type="deadline">12월 9일까지</Marker>);
    const el = screen.getByText("12월 9일까지");
    expect(el.tagName).toBe("MARK");
    expect(el).toHaveClass("marker");
    expect(el.style.getPropertyValue("--mc")).toBe("var(--color-deadline-hl)");
  });

  it("유형이 없으면 라임", () => {
    render(<Marker>강조</Marker>);
    expect(screen.getByText("강조").style.getPropertyValue("--mc")).toBe("var(--color-lime)");
  });

  it("animate={false}면 칠해지는 애니메이션을 끈다", () => {
    render(<Marker animate={false}>정지</Marker>);
    expect(screen.getByText("정지")).toHaveClass("marker-static");
  });
});
