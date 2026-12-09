import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProgressBar } from "./ProgressBar";
import { Ring } from "./Ring";

describe("ProgressBar", () => {
  it("progressbar 역할과 값을 알린다", () => {
    render(<ProgressBar value={3} max={5} label="완료 진행률" />);
    const bar = screen.getByRole("progressbar", { name: "완료 진행률" });
    expect(bar).toHaveAttribute("aria-valuenow", "3");
    expect(bar).toHaveAttribute("aria-valuemax", "5");
    expect((bar.firstElementChild as HTMLElement).style.width).toBe("60%");
  });

  it("max가 0이거나 값이 넘쳐도 0~100%로 막는다", () => {
    const { rerender } = render(<ProgressBar value={0} max={0} label="a" />);
    expect((screen.getByRole("progressbar").firstElementChild as HTMLElement).style.width).toBe("0%");
    rerender(<ProgressBar value={9} max={5} label="a" />);
    expect((screen.getByRole("progressbar").firstElementChild as HTMLElement).style.width).toBe("100%");
  });
});

describe("Ring", () => {
  it("완료율을 글자와 aria-label로 함께 알린다", () => {
    render(<Ring value={62.4} label="이번 주 완료율" />);
    const ring = screen.getByRole("img", { name: "이번 주 완료율 62%" });
    expect(ring).toHaveTextContent("62%");
  });

  it("0%일 때는 둥근 끝이 점으로 남지 않게 진행 호를 그리지 않는다", () => {
    const { container } = render(<Ring value={0} label="완료율" />);
    expect(container.querySelectorAll("circle")).toHaveLength(1);
  });
});
