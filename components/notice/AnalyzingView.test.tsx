import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyzingView } from "./AnalyzingView";

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

describe("AnalyzingView (7.4 · FR-13)", () => {
  it("쭉이 애니메이션, 안내 문구, 3단계, 스켈레톤 카드, 취소 버튼", () => {
    const { container } = render(<AnalyzingView stage="read" textInput onCancel={() => {}} />);
    expect(screen.getByText("쭉이가 중요한 곳에 줄 치는 중…")).toBeInTheDocument();
    expect(container.querySelector("svg.animate-mascot")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(container.querySelectorAll('[aria-hidden="true"].animate-pulse').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByRole("button", { name: "취소" })).toBeInTheDocument();
  });

  it("진행 상황이 바뀌면 낭독기에도 알린다 (polite)", () => {
    render(<AnalyzingView stage="extract" textInput={false} onCancel={() => {}} />);
    const live = screen.getByRole("status");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live).toHaveTextContent("할 일 찾기");
  });

  it("20초가 지나면 '조금 오래 걸리고 있어요'", () => {
    render(<AnalyzingView stage="extract" textInput onCancel={() => {}} />);
    expect(screen.queryByText("조금 오래 걸리고 있어요")).toBeNull();
    act(() => void vi.advanceTimersByTime(19_900));
    expect(screen.queryByText("조금 오래 걸리고 있어요")).toBeNull();
    act(() => void vi.advanceTimersByTime(200));
    expect(screen.getByText("조금 오래 걸리고 있어요")).toBeInTheDocument();
  });

  it("[취소]는 키보드로도 누를 수 있다", async () => {
    const onCancel = vi.fn();
    render(<AnalyzingView stage="read" textInput onCancel={onCancel} />);
    const cancel = screen.getByRole("button", { name: "취소" });
    cancel.focus();
    await userEvent.keyboard("{Enter}");
    expect(onCancel).toHaveBeenCalledOnce();
  });
});
