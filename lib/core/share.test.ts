// @vitest-environment node
import { describe, expect, it } from "vitest";
import { LINK_ONLY_MESSAGE, parseShare, stripShareParams } from "./share";

const q = (params: Record<string, string>) => "?" + new URLSearchParams(params).toString();

describe("parseShare: 다른 앱에서 공유로 받은 내용 (D57)", () => {
  it("공유 값이 없으면 none", () => {
    expect(parseShare("")).toEqual({ kind: "none" });
    expect(parseShare("?example=b")).toEqual({ kind: "none" });
    expect(parseShare(q({ text: "  ", title: "", url: "" }))).toEqual({ kind: "none" });
  });

  it("text만 오면 그대로(앞뒤 공백만 정리, 줄바꿈은 유지)", () => {
    expect(parseShare(q({ text: "  내일까지 제출\n준비물: 신분증  " }))).toEqual({
      kind: "text",
      text: "내일까지 제출\n준비물: 신분증",
    });
  });

  it("title·text·url이 다 오면 제목, 글, 링크 순서로 줄을 나눠 채운다", () => {
    expect(parseShare(q({ title: "특강 안내", text: "금요일 19시까지 신청", url: "https://example.com/a" }))).toEqual({
      kind: "text",
      text: "특강 안내\n금요일 19시까지 신청\nhttps://example.com/a",
    });
  });

  it("글 안에 이미 제목이나 링크가 들어 있으면 또 붙이지 않는다", () => {
    const text = "특강 안내 금요일까지 https://example.com/a";
    expect(parseShare(q({ title: "특강 안내", text, url: "https://example.com/a" }))).toEqual({ kind: "text", text });
  });

  it("url만 오면 linkOnly (링크를 열어 읽지 않는다)", () => {
    expect(parseShare(q({ url: "https://example.com/a" }))).toEqual({ kind: "linkOnly" });
  });

  it("글이 링크뿐이어도(크롬이 주소를 text로 보냄) linkOnly", () => {
    expect(parseShare(q({ text: "https://example.com/a" }))).toEqual({ kind: "linkOnly" });
    expect(parseShare(q({ text: "https://a.com/x\nhttp://b.com/y", title: "제목" }))).toEqual({ kind: "linkOnly" });
  });

  it("제목과 링크만 와도 글은 없으니 linkOnly", () => {
    expect(parseShare(q({ title: "공지", url: "https://example.com/a" }))).toEqual({ kind: "linkOnly" });
  });

  it("제목만 오면 제목을 글로 쓴다", () => {
    expect(parseShare(q({ title: "내일 체육복 지참" }))).toEqual({ kind: "text", text: "내일 체육복 지참" });
  });

  it("길이는 자르지 않는다(5,000자 규칙은 입력칸이 그대로 적용한다)", () => {
    const text = "가".repeat(6000);
    expect(parseShare(q({ text }))).toEqual({ kind: "text", text });
  });

  it("링크가 섞인 글은 글이다", () => {
    expect(parseShare(q({ text: "신청은 https://example.com/a 에서 금요일까지" }))).toMatchObject({ kind: "text" });
  });

  it("안내 문구", () => {
    expect(LINK_ONLY_MESSAGE).toBe(
      "링크만 받았어요. 공지를 캡처해서 [+ 새 공지]에 올리거나 내용을 붙여 넣어 주세요",
    );
  });
});

describe("stripShareParams: 주소창에서 공유 내용 지우기", () => {
  it("text·title·url을 지우고 다른 값은 남긴다", () => {
    expect(stripShareParams("?text=a&title=b&url=c&example=b")).toBe("?example=b");
  });
  it("남는 게 없으면 빈 문자열", () => {
    expect(stripShareParams("?text=a&title=b&url=c")).toBe("");
    expect(stripShareParams("")).toBe("");
  });
});
