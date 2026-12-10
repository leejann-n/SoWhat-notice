import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "./Dialog";

function Host({ onClose = () => {} }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>열기</button>
      <button>뒤쪽 버튼</button>
      {open && (
        <Dialog
          title="확인해 주세요"
          onClose={() => {
            onClose();
            setOpen(false);
          }}
        >
          <input aria-label="확인 문구" />
          <button>취소</button>
          <button>확인</button>
        </Dialog>
      )}
    </>
  );
}

describe("Dialog 포커스 (QUALITY K1)", () => {
  it("열면 첫 버튼에 포커스가 간다(입력칸이 앞에 있어도 버튼 기준)", async () => {
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "열기" }));
    expect(screen.getByRole("button", { name: "취소" })).toHaveFocus();
  });

  it("Tab은 창 안에서만 돈다: 마지막에서 처음으로, Shift+Tab은 처음에서 마지막으로", async () => {
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "열기" }));
    await userEvent.tab(); // 확인
    expect(screen.getByRole("button", { name: "확인" })).toHaveFocus();
    await userEvent.tab(); // 처음(입력칸)으로
    expect(screen.getByLabelText("확인 문구")).toHaveFocus();
    await userEvent.tab({ shift: true }); // 마지막으로
    expect(screen.getByRole("button", { name: "확인" })).toHaveFocus();
    for (let i = 0; i < 8; i++) {
      await userEvent.tab();
      expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("포커스가 창 밖(예: 바깥을 눌러 body)에 있어도 Tab을 누르면 창 안으로 돌아온다", async () => {
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "열기" }));
    (document.activeElement as HTMLElement).blur();
    await userEvent.tab();
    expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
  });

  it("Esc로 닫고, 닫으면 연 버튼으로 포커스가 돌아온다", async () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    const opener = screen.getByRole("button", { name: "열기" });
    await userEvent.click(opener);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  it("버튼이 하나도 없으면 창 자체에 포커스를 둔다", async () => {
    render(
      <Dialog title="알림" onClose={() => {}}>
        <p>안내만 있어요</p>
      </Dialog>,
    );
    expect(screen.getByRole("dialog")).toHaveFocus();
  });
});

describe("모든 모달은 같은 포커스 규칙을 쓴다", () => {
  it('role="dialog"는 Dialog·Overlay에만 있다(직접 만든 창은 포커스를 가두지 못한다)', () => {
    const roots = ["components", "app"];
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) && readFileSync(path, "utf8").includes('role="dialog"')) hits.push(path.replaceAll("\\", "/"));
      }
    };
    roots.forEach(walk);
    expect(hits.sort()).toEqual(["components/home/Dialog.tsx", "components/ui/Overlay.tsx"]);
  });
});
