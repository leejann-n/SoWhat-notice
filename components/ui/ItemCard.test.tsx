import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Item } from "@/lib/core/types";
import { ItemCard } from "./ItemCard";

const NOW = new Date("2026-12-09T10:00:00+09:00");
type Card = Pick<Item, "id" | "type" | "text" | "detail" | "due" | "done" | "needsReview">;
const base: Card = { id: "a", type: "todo", text: "동의서 내기", done: false, needsReview: false };
const deadline: Card = {
  ...base,
  type: "deadline",
  text: "PRD 문서 제출하기",
  detail: "질문게시판",
  due: { date: "2026-12-11", time: "12:30", raw: "금요일 12:30" },
};

describe("ItemCard", () => {
  it("마감: 체크박스 · 문장과 보조 정보 · D-day 도장, 왼쪽에 유형 색 선", () => {
    const { container } = render(<ItemCard item={deadline} now={NOW} />);
    expect(screen.getByRole("checkbox", { name: "PRD 문서 제출하기 완료" })).not.toBeChecked();
    expect(screen.getByText("PRD 문서 제출하기")).toBeInTheDocument();
    expect(screen.getByText(/질문게시판/)).toBeInTheDocument();
    expect(screen.getByText(/12\/11\(금\) 12:30/)).toBeInTheDocument();
    expect(screen.getByText("D-2").closest("[data-kind]")).toHaveAttribute("data-kind", "warn");
    expect(screen.getByText("마감").closest("[data-type]")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("border-l-4", "border-l-deadline", "bg-surface");
  });

  it("할 일: 도장이 없고 체크박스가 있다", () => {
    render(<ItemCard item={base} now={NOW} />);
    expect(screen.getByRole("checkbox")).toBeInTheDocument();
    expect(screen.queryByText(/^D-|지남/)).toBeNull();
    expect(screen.getByText("할 일").closest("[data-type]")).toBeInTheDocument();
  });

  it.each([
    ["risk", "놓치면", "border-l-risk"],
    ["dont", "금지", "border-l-dont"],
  ] as const)("%s는 체크박스 대신 유형 라벨", (type, label, line) => {
    const { container } = render(<ItemCard item={{ ...base, type, text: "문장" }} now={NOW} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText(label).closest("[data-type]")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass(line);
  });

  it("확인 필요면 라벨이 보인다", () => {
    render(<ItemCard item={{ ...base, needsReview: true }} now={NOW} />);
    expect(screen.getByText("확인 필요")).toBeInTheDocument();
    render(<ItemCard item={base} now={NOW} />);
    expect(screen.getAllByText("확인 필요")).toHaveLength(1);
  });

  it("완료하면 줄이 그어지고 도장이 쾅 찍힌다", () => {
    render(<ItemCard item={{ ...deadline, done: true }} now={NOW} />);
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByText("PRD 문서 제출하기")).toHaveClass("line-through");
    expect(screen.getByText("D-2").closest("[data-kind]")).toHaveClass("animate-stamp");
  });

  it("지난 마감은 지남 도장", () => {
    const past = { ...deadline, due: { date: "2026-12-08", raw: "어제" } };
    render(<ItemCard item={past} now={NOW} />);
    expect(screen.getByText("지남").closest("[data-kind]")).toHaveAttribute("data-kind", "hot");
  });

  it("체크박스는 키보드(Tab·Space)로 조작하고 포커스 표시가 있다", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<ItemCard item={base} now={NOW} onToggle={onToggle} />);
    await user.tab();
    const box = screen.getByRole("checkbox");
    expect(box).toHaveFocus();
    expect(box.className).toContain("focus-visible:outline");
    await user.keyboard(" ");
    expect(onToggle).toHaveBeenCalledWith("a");
  });

  it("문장을 누르면 열기, 키보드로도 열 수 있다", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<ItemCard item={base} now={NOW} onOpen={onOpen} />);
    const open = screen.getByRole("button", { name: /동의서 내기/ });
    expect(open.className).toContain("focus-visible:outline");
    await user.click(open);
    await user.keyboard("{Tab}{Tab}");
    open.focus();
    await user.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(onOpen).toHaveBeenCalledWith("a");
  });

  describe("showTypeLabel (그룹 제목 아래에서는 false)", () => {
    it("기본값은 true라서 유형 라벨이 눈에 보인다", () => {
      const { container } = render(<ItemCard item={deadline} now={NOW} />);
      expect(container.querySelector("[data-type]")).toBeInTheDocument();
      expect(container.querySelector(".sr-only")).toBeNull();
    });

    it.each([
      ["deadline", "마감", deadline],
      ["todo", "할 일", base],
      ["risk", "놓치면", { ...base, type: "risk" as const }],
      ["dont", "금지", { ...base, type: "dont" as const }],
    ])("false면 %s 라벨을 숨기고 화면 낭독기용 글자로만 읽힌다", (_, label, item) => {
      const { container } = render(<ItemCard item={item} now={NOW} showTypeLabel={false} />);
      expect(container.querySelector("[data-type]")).toBeNull();
      const hidden = screen.getByText(label);
      expect(hidden).toHaveClass("sr-only");
      // 유형 색 선은 그대로 남는다
      expect(container.firstElementChild!.className).toMatch(/border-l-(deadline|todo|risk|dont)/);
    });

    it("false여도 체크박스·도장·확인 필요는 그대로다", () => {
      render(<ItemCard item={{ ...deadline, needsReview: true }} now={NOW} showTypeLabel={false} />);
      expect(screen.getByRole("checkbox", { name: "PRD 문서 제출하기 완료" })).toBeInTheDocument();
      expect(screen.getByText("D-2")).toBeInTheDocument();
      expect(screen.getByText("확인 필요")).toBeInTheDocument();
    });

    it("false인 놓치면·금지 카드는 체크박스가 없고 낭독 글자가 문장 앞에 온다", () => {
      render(<ItemCard item={{ ...base, type: "risk", text: "미제출 시 불이익" }} now={NOW} showTypeLabel={false} />);
      expect(screen.queryByRole("checkbox")).toBeNull();
      expect(screen.getByText("놓치면").parentElement).toHaveTextContent("놓치면 미제출 시 불이익");
    });
  });
  describe("결과 화면용 동작", () => {
    it("카드 아무 데나 누르면 열리지만 체크박스·✎·✕·확인 필요는 열지 않는다", async () => {
      const user = userEvent.setup();
      const handlers = { onOpen: vi.fn(), onToggle: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(), onReview: vi.fn() };
      render(<ItemCard item={{ ...deadline, needsReview: true }} now={NOW} {...handlers} />);
      await user.click(screen.getByText(/질문게시판/));
      expect(handlers.onOpen).toHaveBeenCalledTimes(1);
      await user.click(screen.getByRole("checkbox"));
      await user.click(screen.getByRole("button", { name: "PRD 문서 제출하기 수정" }));
      await user.click(screen.getByRole("button", { name: "PRD 문서 제출하기 삭제" }));
      await user.click(screen.getByRole("button", { name: "확인 필요" }));
      expect(handlers.onOpen).toHaveBeenCalledTimes(1);
      expect(handlers.onToggle).toHaveBeenCalledWith("a");
      expect(handlers.onEdit).toHaveBeenCalledWith("a");
      expect(handlers.onDelete).toHaveBeenCalledWith("a");
      expect(handlers.onReview).toHaveBeenCalledWith("a");
    });

    it("직접 추가 항목에는 라벨이 붙고, children은 카드 아래에 나온다", () => {
      render(
        <ItemCard item={{ ...base, origin: "user" }} now={NOW}>
          <p>덧붙임</p>
        </ItemCard>,
      );
      expect(screen.getByText("직접 추가")).toBeInTheDocument();
      expect(screen.getByText("덧붙임")).toBeInTheDocument();
    });
  });
});

describe("ItemCard 빈 children", () => {
  it("false뿐인 children은 빈 칸을 그리지 않는다(카드 높이 유지)", () => {
    const { container } = render(
      <ItemCard item={{ ...base }} now={NOW}>
        {false}
        {null}
      </ItemCard>,
    );
    expect(container.querySelector(".basis-full")).toBeNull();
  });

  it("읽기 전용이면 체크박스를 눌러도 바뀌지 않고 onToggle을 부르지 않는다 (FR-32)", async () => {
    const onToggle = vi.fn();
    render(<ItemCard item={{ ...base, done: true }} readOnly onToggle={onToggle} />);
    const box = screen.getByRole("checkbox", { name: "동의서 내기 완료" });
    expect(box).toBeDisabled();
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(onToggle).not.toHaveBeenCalled();
  });
});
