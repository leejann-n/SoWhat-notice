import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toast } from "./Toast";

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

describe("Toast", () => {
  it("상태 알림으로 읽히고 메시지와 [되돌리기]가 보인다", () => {
    render(<Toast message="삭제했어요" onAction={() => {}} onClose={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent("삭제했어요");
    expect(screen.getByRole("button", { name: "되돌리기" })).toBeInTheDocument();
  });

  it("5초 뒤에 닫힌다", () => {
    const onClose = vi.fn();
    render(<Toast message="저장했어요" onClose={onClose} />);
    act(() => void vi.advanceTimersByTime(4900));
    expect(onClose).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(200));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("[되돌리기]를 누르면 동작 후 닫힌다", async () => {
    const onAction = vi.fn();
    const onClose = vi.fn();
    render(<Toast message="삭제했어요" onAction={onAction} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("행동이 없으면 버튼도 없고, 닫기 버튼에 aria-label이 있다", async () => {
    const onClose = vi.fn();
    render(<Toast message="저장했어요" onClose={onClose} />);
    expect(screen.queryByRole("button", { name: "되돌리기" })).toBeNull();
    const close = screen.getByRole("button", { name: "닫기" });
    expect(close.className).toContain("focus-visible:outline");
    await userEvent.click(close);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("포커스가 안에 있는 동안은 사라지지 않는다 (키보드 사용자)", () => {
    const onClose = vi.fn();
    render(<Toast message="삭제했어요" onAction={() => {}} onClose={onClose} />);
    act(() => screen.getByRole("button", { name: "되돌리기" }).focus());
    act(() => void vi.advanceTimersByTime(8000));
    expect(onClose).not.toHaveBeenCalled();
    act(() => screen.getByRole("button", { name: "되돌리기" }).blur());
    act(() => void vi.advanceTimersByTime(5100));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("duration을 바꿀 수 있다", () => {
    const onClose = vi.fn();
    render(<Toast message="a" duration={1000} onClose={onClose} />);
    act(() => void vi.advanceTimersByTime(1100));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
