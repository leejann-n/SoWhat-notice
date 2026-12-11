import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DEMO_CARDS, WelcomeDemo } from "./WelcomeDemo";

describe("WelcomeDemo (시연 그림)", () => {
  it("그림 하나로 읽히고, 무엇을 보여 주는지 말해 준다", () => {
    render(<WelcomeDemo />);
    const img = screen.getByRole("img");
    expect(img.tagName.toLowerCase()).toBe("svg");
    expect(img).toHaveAccessibleName(/마감.*할 일.*놓치면.*금지/);
  });

  it("카드 4종이 색과 함께 글자 라벨(마감·할 일·놓치면·금지)로 구분된다", () => {
    const { container } = render(<WelcomeDemo />);
    expect(DEMO_CARDS.map((c) => c.label)).toEqual(["마감", "할 일", "놓치면", "금지"]);
    for (const card of DEMO_CARDS) {
      expect(container.textContent).toContain(card.label);
      expect(container.textContent).toContain(card.title);
    }
    expect(container.querySelectorAll(".welcome-card")).toHaveLength(4);
  });

  it("원문에 근거 문장 4개가 있고 각각에 라임 형광펜이 칠해진다", () => {
    const { container } = render(<WelcomeDemo />);
    for (const card of DEMO_CARDS) expect(container.textContent).toContain(card.evidence);
    const paints = container.querySelectorAll(".welcome-paint");
    expect(paints).toHaveLength(4);
    paints.forEach((paint) => expect(paint).toHaveClass("fill-lime"));
  });

  it("애니메이션 순서: 카드가 차례로 나온 뒤 형광펜이 차례로 칠해지고, 전체가 3~4초 안에 끝난다", () => {
    const { container } = render(<WelcomeDemo />);
    const delay = (el: Element) => parseFloat((el as SVGElement).style.getPropertyValue("--delay"));
    const cards = [...container.querySelectorAll(".welcome-card")].map(delay);
    const paints = [...container.querySelectorAll(".welcome-paint")].map(delay);
    expect([...cards].sort((a, b) => a - b)).toEqual(cards);
    expect([...paints].sort((a, b) => a - b)).toEqual(paints);
    expect(Math.min(...paints)).toBeGreaterThanOrEqual(Math.max(...cards)); // 카드가 갈라진 다음에 칠한다
    const end = Math.max(...paints) + 0.4; // 칠하는 데 0.4초(DESIGN.md 4장)
    expect(end).toBeGreaterThanOrEqual(3);
    expect(end).toBeLessThanOrEqual(4);
  });

  it("CSS·SVG로만 만든다: 이미지·영상·외부 파일·임의 색상이 없다", () => {
    const { container } = render(<WelcomeDemo />);
    expect(container.querySelector("img, image, video, canvas, picture, source, use, foreignObject, style, script")).toBeNull();
    expect(container.innerHTML).not.toMatch(/(href|src)=/);
    expect(container.innerHTML).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/); // 색은 토큰(클래스·CSS 변수)으로만
  });

  it("유형 색은 토큰이다(글자는 -t, 막대는 진한 색)", () => {
    const { container } = render(<WelcomeDemo />);
    expect(container.innerHTML).toContain("fill-deadline-t");
    expect(container.innerHTML).toContain("fill-todo-t");
    expect(container.innerHTML).toContain("fill-risk-t");
    expect(container.innerHTML).toContain("fill-dont-t");
  });

  it("움직이는 요소는 동작 줄이기에서 끈 모습(끝난 장면)이 기본 모양이다: 숨김 속성이 없다", () => {
    const { container } = render(<WelcomeDemo />);
    expect(container.innerHTML).not.toMatch(/opacity="0"|visibility|display:\s*none|scaleX\(0\)/);
  });

  it("원문에 날짜가 박혀 있지 않다(날짜가 지나도 낡아 보이지 않게 요일 표현을 쓴다)", () => {
    const { container } = render(<WelcomeDemo />);
    expect(container.textContent).toContain("금요일 19시까지 신청서를 내 주세요");
    expect(container.textContent).not.toMatch(/\d+\s*월\s*\d+\s*일|\d{4}[-./]\d{1,2}/);
  });
});
