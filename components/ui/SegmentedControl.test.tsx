import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "./SegmentedControl";

const options = [
  { value: "list", label: "목록" },
  { value: "cal", label: "달력" },
  { value: "raw", label: "원문" },
];

describe("SegmentedControl", () => {
  it("라디오 그룹으로 읽히고 선택된 것만 Tab 대상이다", () => {
    render(<SegmentedControl label="보기 방식" options={options} value="cal" onChange={() => {}} />);
    expect(screen.getByRole("radiogroup", { name: "보기 방식" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "달력" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "달력" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "목록" })).toHaveAttribute("tabindex", "-1");
  });

  it("클릭하면 onChange", async () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="보기" options={options} value="list" onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "원문" }));
    expect(onChange).toHaveBeenCalledWith("raw");
  });

  it("화살표 키로 옮기고 처음·끝에서 돌아간다", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SegmentedControl label="보기" options={options} value="raw" onChange={onChange} />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("list");
    await user.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith("cal");
  });

  it("포커스 표시가 있다", () => {
    render(<SegmentedControl label="보기" options={options} value="list" onChange={() => {}} />);
    expect(screen.getByRole("radio", { name: "목록" }).className).toContain("focus-visible:outline");
  });
});
