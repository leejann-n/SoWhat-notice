import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
import NotFound from "./not-found";

describe("앱 전체 404 (QUALITY 7번)", () => {
  it("한국어 안내와 [홈으로]를 보여 준다(영어 기본 화면이 아니다)", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("페이지를 찾지 못했어요");
    expect(screen.getByRole("link", { name: "홈으로" })).toHaveAttribute("href", "/");
    expect(document.body.textContent).not.toMatch(/This page could not be found/);
  });
});
