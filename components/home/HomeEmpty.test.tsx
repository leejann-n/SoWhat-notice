import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
import { HomeEmpty } from "./HomeEmpty";

describe("HomeEmpty", () => {
  it("빈 홈의 제목이 페이지의 h1이다 (axe page-has-heading-one)", () => {
    render(<HomeEmpty />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요");
  });
});
