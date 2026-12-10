import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { BottomSheet } from "./BottomSheet";
import { SidePanel } from "./SidePanel";

const PANELS = [
  ["BottomSheet", BottomSheet],
  ["SidePanel", SidePanel],
] as const;

describe.each(PANELS)("%s", (_, Panel) => {
  const body = (
    <>
      <button>첫째</button>
      <button>둘째</button>
    </>
  );

  it("열리면 대화상자 역할과 이름이 있고, 닫혀 있으면 없다", () => {
    const { rerender } = render(<Panel open={false} onClose={() => {}} title="메모">{body}</Panel>);
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(<Panel open onClose={() => {}} title="메모">{body}</Panel>);
    const dialog = screen.getByRole("dialog", { name: "메모" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("열면 첫 버튼에 포커스가 가고, Tab은 창 안에서만 돈다 (Dialog와 같은 규칙)", async () => {
    render(<Panel open onClose={() => {}} title="메모">{body}</Panel>);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    expect(document.activeElement?.tagName).toBe("BUTTON");
    for (let i = 0; i < 6; i++) {
      await userEvent.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("ESC로 닫는다", async () => {
    const onClose = vi.fn();
    render(<Panel open onClose={onClose} title="메모">{body}</Panel>);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("바깥(배경)을 누르면 닫고, 안쪽을 누르면 닫지 않는다", async () => {
    const onClose = vi.fn();
    render(<Panel open onClose={onClose} title="메모">{body}</Panel>);
    await userEvent.click(screen.getByRole("button", { name: "첫째" }));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId("overlay-backdrop"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("닫기 버튼에 aria-label이 있다", async () => {
    const onClose = vi.fn();
    render(<Panel open onClose={onClose} title="메모">{body}</Panel>);
    const close = screen.getByRole("button", { name: "닫기" });
    expect(close.className).toContain("focus-visible:outline");
    await userEvent.click(close);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("열리면 포커스가 안으로 들어오고 Tab이 밖으로 새지 않는다", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button>바깥</button>
        <Panel open onClose={() => {}} title="메모">{body}</Panel>
      </>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    for (let i = 0; i < 8; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 8; i++) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("닫히면 열기 전에 있던 곳으로 포커스가 돌아간다", async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>열기</button>
          <Panel open={open} onClose={() => setOpen(false)} title="메모">{body}</Panel>
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole("button", { name: "열기" });
    await userEvent.click(opener);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });
});

describe("BottomSheet 아래로 쓸기", () => {
  const swipe = (handle: HTMLElement, from: number, to: number) => {
    fireEvent.pointerDown(handle, { pointerId: 1, clientY: from });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: to });
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: to });
  };

  it("충분히 아래로 쓸면 닫힌다", () => {
    const onClose = vi.fn();
    render(<BottomSheet open onClose={onClose} title="메모"><p>내용</p></BottomSheet>);
    swipe(screen.getByTestId("sheet-handle"), 100, 260);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("조금 쓸거나 위로 쓸면 닫히지 않는다", () => {
    const onClose = vi.fn();
    render(<BottomSheet open onClose={onClose} title="메모"><p>내용</p></BottomSheet>);
    swipe(screen.getByTestId("sheet-handle"), 100, 130);
    swipe(screen.getByTestId("sheet-handle"), 100, 20);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("SidePanel", () => {
  it("오른쪽 380px 패널이다", () => {
    render(<SidePanel open onClose={() => {}} title="메모"><p>내용</p></SidePanel>);
    expect(screen.getByRole("dialog")).toHaveClass("w-[380px]", "right-0");
  });
});
