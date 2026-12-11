import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordAuthEvent } from "@/lib/client/authDiag";
import { AuthDiagnostics } from "./AuthDiagnostics";

beforeEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("AuthDiagnostics (진단 기록 보기)", () => {
  it("접힌 영역이고, 열면 기록이 한 줄씩 보인다", async () => {
    recordAuthEvent("INITIAL_SESSION", true);
    recordAuthEvent("SIGNED_OUT", false);
    render(<AuthDiagnostics />);
    const details = screen.getByText("진단 기록 보기").closest("details")!;
    expect(details.open).toBe(false);
    await userEvent.click(screen.getByText("진단 기록 보기"));
    expect(details.open).toBe(true);
    expect(await screen.findByText(/INITIAL_SESSION/)).toBeInTheDocument();
    expect(screen.getByText(/사용자가 누르지 않음/)).toBeInTheDocument();
  });

  it("기록이 없으면 안내 문구를 보여 주고 [복사]는 쓸 수 없다", async () => {
    render(<AuthDiagnostics />);
    await userEvent.click(screen.getByText("진단 기록 보기"));
    expect(await screen.findByText("아직 기록이 없어요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "복사" })).toBeDisabled();
  });

  it("무엇을 남기고 무엇을 안 남기는지 짧게 알려 준다", async () => {
    render(<AuthDiagnostics />);
    await userEvent.click(screen.getByText("진단 기록 보기"));
    expect(screen.getByText(/이 브라우저에만/)).toBeInTheDocument();
    expect(screen.getByText(/토큰·이메일은 없어요/)).toBeInTheDocument();
  });

  it("[복사]를 누르면 기록 전체를 클립보드에 넣고 알려 준다", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    recordAuthEvent("TOKEN_REFRESHED", true);
    render(<AuthDiagnostics />);
    await userEvent.click(screen.getByText("진단 기록 보기"));
    await userEvent.click(screen.getByRole("button", { name: "복사" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toContain("TOKEN_REFRESHED");
    expect(await screen.findByText("복사했어요")).toBeInTheDocument();
  });

  it("복사가 막히면 짧게 알려 준다", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    recordAuthEvent("TOKEN_REFRESHED", true);
    render(<AuthDiagnostics />);
    await userEvent.click(screen.getByText("진단 기록 보기"));
    await userEvent.click(screen.getByRole("button", { name: "복사" }));
    expect(await screen.findByText("복사하지 못했어요. 기록을 직접 선택해서 복사해 주세요")).toBeInTheDocument();
  });

  it("열 때마다 최신 기록을 다시 읽는다", async () => {
    render(<AuthDiagnostics />);
    await userEvent.click(screen.getByText("진단 기록 보기"));
    await userEvent.click(screen.getByText("진단 기록 보기")); // 닫기
    recordAuthEvent("SIGNED_IN", true);
    await userEvent.click(screen.getByText("진단 기록 보기"));
    expect(await screen.findByText(/SIGNED_IN/)).toBeInTheDocument();
  });
});
