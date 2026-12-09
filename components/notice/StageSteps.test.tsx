import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StageSteps } from "./StageSteps";

const states = () =>
  screen.getAllByRole("listitem").map((li) => `${li.textContent?.replace(/^[0-9]+/, "").replace(/(완료|진행 중|대기)$/, "")}:${li.dataset.state}`);

describe("StageSteps (FR-13)", () => {
  it("이미지는 글자 읽기부터 차례로 진행한다", () => {
    const { rerender } = render(<StageSteps stage="read" textInput={false} />);
    expect(states()).toEqual(["글자 읽기:active", "할 일 찾기:todo", "근거 확인:todo"]);
    rerender(<StageSteps stage="extract" textInput={false} />);
    expect(states()).toEqual(["글자 읽기:done", "할 일 찾기:active", "근거 확인:todo"]);
    rerender(<StageSteps stage="verify" textInput={false} />);
    expect(states()).toEqual(["글자 읽기:done", "할 일 찾기:done", "근거 확인:active"]);
  });

  it("텍스트는 글자 읽기를 바로 완료로 표시한다", () => {
    render(<StageSteps stage="read" textInput />);
    expect(states()).toEqual(["글자 읽기:done", "할 일 찾기:active", "근거 확인:todo"]);
  });

  it("현재 단계를 aria-current로, 상태를 글자로 알린다 (색에만 기대지 않는다)", () => {
    render(<StageSteps stage="extract" textInput={false} />);
    expect(screen.getByRole("list", { name: "진행 단계" })).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items[1]).toHaveAttribute("aria-current", "step");
    expect(items[0]).not.toHaveAttribute("aria-current");
    expect(items[0]).toHaveTextContent("글자 읽기완료");
    expect(items[1]).toHaveTextContent("할 일 찾기진행 중");
    expect(items[2]).toHaveTextContent("근거 확인대기");
  });
});
