import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
import { HomeEmpty } from "./HomeEmpty";

describe("HomeEmpty", () => {
  it("빈 홈의 제목이 페이지의 h1이다 (axe page-has-heading-one)", () => {
    render(<HomeEmpty />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요");
  });

  it("버튼 아래에 작은 링크 '처음이라면 · 30초 소개 보기'가 있고 소개 화면(?tour=1)으로 간다 (D56)", () => {
    render(<HomeEmpty />);
    const link = screen.getByRole("link", { name: "처음이라면 · 30초 소개 보기" });
    expect(link).toHaveAttribute("href", "/welcome?tour=1");
    const buttons = screen.getByRole("button", { name: "예시 공지로 체험하기" });
    expect(buttons.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("시연 애니메이션은 홈에 넣지 않는다", () => {
    const { container } = render(<HomeEmpty />);
    expect(container.querySelector(".welcome-card, .welcome-paint, svg[role='img'][aria-label*='시연']")).toBeNull();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });
});
