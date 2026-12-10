import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SkipLink } from "./SkipLink";

function Page() {
  return (
    <>
      <SkipLink />
      <header>
        <a href="/">홈</a>
      </header>
      <main>
        <h1>제목</h1>
        <button>본문 버튼</button>
      </main>
    </>
  );
}

describe("SkipLink (QUALITY K2)", () => {
  it("Tab을 처음 누르면 '본문으로 건너뛰기'가 첫 정지다", async () => {
    render(<Page />);
    await userEvent.tab();
    expect(screen.getByRole("link", { name: "본문으로 건너뛰기" })).toHaveFocus();
  });

  it("누르면(Enter) 본문(main)으로 포커스가 가고, 다음 Tab은 본문 안 버튼이다", async () => {
    render(<Page />);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("main")).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "본문 버튼" })).toHaveFocus();
  });

  it("평소에는 화면에서 보이지 않고(sr-only) 포커스가 오면 보인다", () => {
    render(<Page />);
    const link = screen.getByRole("link", { name: "본문으로 건너뛰기" });
    expect(link.className).toContain("sr-only");
    expect(link.className).toContain("focus:not-sr-only");
  });

  it("본문이 없는 화면에서도 오류를 내지 않는다", async () => {
    render(<SkipLink />);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("link", { name: "본문으로 건너뛰기" })).toBeInTheDocument();
  });
});
