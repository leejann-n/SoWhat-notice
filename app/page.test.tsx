import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "@/app/page";

describe("HomePage", () => {
  it("서비스 이름을 보여 준다", () => {
    render(<HomePage />);
    expect(screen.getByRole("main")).toHaveTextContent("그래서 뭐 해?");
  });
});
