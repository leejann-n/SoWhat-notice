import { describe, expect, it } from "vitest";
import { htmlToText } from "./docx";

describe("htmlToText (FR-03)", () => {
  it("문단은 줄을 나눈다", () => {
    expect(htmlToText("<p>첫째 줄</p><p>둘째 줄</p>")).toBe("첫째 줄\n둘째 줄");
  });

  it("표는 칸을 ' | '로 잇고 줄마다 한 행으로 쓴다", () => {
    const html =
      "<table><tr><td>항목</td><td>마감</td></tr><tr><td>보고서</td><td>12월 9일</td></tr></table>";
    expect(htmlToText(html)).toBe("항목 | 마감\n보고서 | 12월 9일");
  });

  it("칸 안의 문단과 줄바꿈은 한 줄로 합친다", () => {
    expect(htmlToText("<table><tr><td><p>가</p><p>나</p></td><td>다<br/>라</td></tr></table>")).toBe(
      "가 나 | 다 라",
    );
  });

  it("표 앞뒤 글은 따로 줄을 쓴다", () => {
    expect(htmlToText("<p>안내</p><table><tr><td>a</td><td>b</td></tr></table><p>끝</p>")).toBe(
      "안내\na | b\n끝",
    );
  });

  it("링크는 '글자 (주소)'로 쓴다", () => {
    expect(htmlToText('<p><a href="https://forms.gle/x">신청 링크</a>로 신청</p>')).toBe(
      "신청 링크 (https://forms.gle/x)로 신청",
    );
  });

  it("글자가 주소와 같거나 http가 아니면 주소를 더하지 않는다", () => {
    expect(htmlToText('<p><a href="https://a.kr">https://a.kr</a></p>')).toBe("https://a.kr");
    expect(htmlToText('<p><a href="mailto:a@b.kr">메일</a></p>')).toBe("메일");
    expect(htmlToText('<p><a href="#top">위로</a></p>')).toBe("위로");
  });

  it("목록은 '- '로 시작한다", () => {
    expect(htmlToText("<ul><li>하나</li><li>둘</li></ul>")).toBe("- 하나\n- 둘");
  });

  it("빈 줄과 여분의 공백은 정리한다", () => {
    expect(htmlToText("<p> 가   나 </p><p></p><p>다</p>")).toBe("가 나\n다");
  });
});
