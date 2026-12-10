import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PrivacyPage, { metadata } from "./page";

describe("/privacy 개인정보처리방침", () => {
  it("제목과 탭 제목이 있다", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("개인정보처리방침");
    expect(metadata.title).toBe("개인정보처리방침 · 그래서 뭐 해?");
  });

  it("여섯 개 구역이 순서대로 있다", () => {
    render(<PrivacyPage />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "1. 수집하는 정보",
      "2. 이용 목적",
      "3. AI 분석을 위한 전송",
      "4. 보관 기간과 삭제",
      "5. 로그인하지 않고 쓸 때",
      "6. 문의",
    ]);
  });

  it("수집하는 정보: 구글 이메일·이름, 저장하는 공지 텍스트와 할 일, 로그인할 때는 다른 권한을 요청하지 않는다", () => {
    render(<PrivacyPage />);
    const collect = screen.getByRole("region", { name: "1. 수집하는 정보" });
    expect(collect).toHaveTextContent("이메일 주소와 이름");
    expect(collect).toHaveTextContent("공지의 텍스트(원문)");
    expect(collect).toHaveTextContent("할 일, 마감, 메모");
    expect(collect).toHaveTextContent("로그인할 때는 구글 캘린더 같은 다른 권한을 요청하지 않아요");
  });

  it("AI 분석을 위해 Anthropic API로 전송되고, 원본 이미지·파일은 저장하지 않는다고 밝힌다", () => {
    render(<PrivacyPage />);
    const ai = screen.getByRole("region", { name: "3. AI 분석을 위한 전송" });
    expect(ai).toHaveTextContent("Anthropic API로 전송");
    expect(ai).toHaveTextContent("원본 이미지와 파일은 저장하지 않아요");
    expect(ai).toHaveTextContent("공지 내용을 남기지 않아요");
  });

  it("탈퇴하면 즉시 삭제하고, 게스트 데이터는 브라우저에만 저장된다고 밝힌다", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("region", { name: "4. 보관 기간과 삭제" })).toHaveTextContent(
      "탈퇴하면 계정과 저장한 공지·할 일을 바로 삭제해요",
    );
    expect(screen.getByRole("region", { name: "5. 로그인하지 않고 쓸 때" })).toHaveTextContent(
      "이 브라우저에만 저장돼요",
    );
  });

  it("문의처는 메일 링크이고, 홈으로 돌아가는 링크가 있다", () => {
    render(<PrivacyPage />);
    const contact = screen.getByRole("region", { name: "6. 문의" });
    expect(within(contact).getByRole("link", { name: "jeaeun02@gmail.com" })).toHaveAttribute(
      "href",
      "mailto:jeaeun02@gmail.com",
    );
    expect(screen.getByRole("link", { name: "홈으로 돌아가기" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "그래서 뭐 해? 홈" })).toHaveAttribute("href", "/");
  });

  it("구글 캘린더 연결: 선택했을 때만, 전용 캘린더만, 토큰은 암호화 저장, 해제·탈퇴 때 정리 (FR-30)", () => {
    render(<PrivacyPage />);
    const collect = screen.getByRole("region", { name: "1. 수집하는 정보" });
    expect(collect).toHaveTextContent("[구글 캘린더 연결]을 눌렀을 때만 권한을 요청해요");
    expect(collect).toHaveTextContent("다른 캘린더의 일정은 볼 수 없어요");
    expect(collect).toHaveTextContent("갱신 토큰을 암호화해서 저장해요");
    expect(collect).toHaveTextContent("구독 주소를 저장해요");
    const keep = screen.getByRole("region", { name: "4. 보관 기간과 삭제" });
    expect(keep).toHaveTextContent("저장한 토큰을 지우고 구글 쪽 권한도 철회해요");
    expect(keep).toHaveTextContent("탈퇴하면 전용 캘린더도 함께 지워요");
  });
});
