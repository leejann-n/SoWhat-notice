import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NoticeDateChip } from "./NoticeDateChip";

describe("NoticeDateChip (FR-04)", () => {
  it("'📅 12/9(수) 기준'으로 보여 주고 날짜 입력에 값이 들어 있다", () => {
    render(<NoticeDateChip value="2026-12-09" today="2026-12-09" onChange={() => {}} />);
    expect(screen.getByText("📅 12/9(수) 기준")).toBeInTheDocument();
    expect(screen.getByLabelText("공지 날짜")).toHaveValue("2026-12-09");
  });

  it("날짜를 바꾸면 알린다 (과거·미래 모두)", () => {
    const onChange = vi.fn();
    render(<NoticeDateChip value="2026-12-09" today="2026-12-09" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("공지 날짜"), { target: { value: "2026-11-30" } });
    fireEvent.change(screen.getByLabelText("공지 날짜"), { target: { value: "2027-02-01" } });
    expect(onChange.mock.calls).toEqual([["2026-11-30"], ["2027-02-01"]]);
  });

  it("날짜를 비우면 오늘로 되돌린다", () => {
    const onChange = vi.fn();
    render(<NoticeDateChip value="2026-11-30" today="2026-12-09" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("공지 날짜"), { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith("2026-12-09");
  });

  it("포커스 표시가 있다", () => {
    const { container } = render(<NoticeDateChip value="2026-12-09" today="2026-12-09" onChange={() => {}} />);
    expect(container.firstElementChild!.className).toContain("focus-within:outline");
  });
});
