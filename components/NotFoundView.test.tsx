import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
import { NotFoundView } from "./NotFoundView";

describe("NotFoundView (404 공통 화면)", () => {
  it("쭉이 그림, h1 제목, 안내, [홈으로] 링크가 있다", () => {
    render(<NotFoundView title="페이지를 찾지 못했어요" description="주소를 다시 확인해 주세요" />);
    expect(screen.getByRole("img", { name: "쭉이" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("페이지를 찾지 못했어요");
    expect(screen.getByText("주소를 다시 확인해 주세요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "홈으로" })).toHaveAttribute("href", "/");
  });
});
