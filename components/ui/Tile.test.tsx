import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tile } from "./Tile";

describe("Tile", () => {
  it("일반 타일", () => {
    render(<Tile label="이번 주 마감" value="5" sub="3개 남음" />);
    expect(screen.getByText("이번 주 마감")).toBeInTheDocument();
    expect(screen.getByText("5")).toHaveClass("tabular-nums");
    expect(screen.getByText("3개 남음")).toBeInTheDocument();
  });

  it("ink 타일은 검정 바탕에 라임 숫자", () => {
    render(<Tile tone="ink" label="오늘 마감" value="2" />);
    expect(screen.getByText("2")).toHaveClass("text-lime");
    expect(screen.getByText("오늘 마감").closest("section,div")).toHaveClass("bg-ink");
  });

  it("라벨과 값이 한 묶음으로 읽힌다", () => {
    render(<Tile label="오늘 마감" value="2" />);
    expect(screen.getByRole("group", { name: "오늘 마감" })).toHaveTextContent("2");
  });
});
