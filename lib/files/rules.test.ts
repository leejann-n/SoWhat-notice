import { describe, expect, it } from "vitest";
import {
  FILE_MESSAGES,
  FILE_MAX_BYTES,
  checkFile,
  decidePdf,
  isScanPage,
  limitText,
  pageTextFrom,
} from "./rules";

const file = (name: string, size = 10, type = "") => {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

describe("checkFile (FR-03)", () => {
  it("pdf와 docx는 확장자로 종류를 알려 준다", () => {
    expect(checkFile(file("공지.pdf"))).toEqual({ ok: true, kind: "pdf" });
    expect(checkFile(file("공지.DOCX"))).toEqual({ ok: true, kind: "docx" });
  });

  it(".doc과 .hwp는 바꿔서 올리라고 안내한다", () => {
    for (const name of ["a.doc", "a.hwp", "a.hwpx"]) {
      expect(checkFile(file(name))).toEqual({ ok: false, message: FILE_MESSAGES.legacy });
    }
    expect(FILE_MESSAGES.legacy).toBe("PDF나 .docx로 바꿔서 올려 주세요");
  });

  it("그 밖의 파일은 거부한다", () => {
    expect(checkFile(file("a.png"))).toEqual({ ok: false, message: FILE_MESSAGES.type });
    expect(checkFile(file("noext"))).toEqual({ ok: false, message: FILE_MESSAGES.type });
  });

  it("빈 파일과 10MB 초과는 거부한다", () => {
    expect(checkFile(file("a.pdf", 0))).toEqual({ ok: false, message: FILE_MESSAGES.type });
    expect(checkFile(file("a.pdf", FILE_MAX_BYTES))).toEqual({ ok: true, kind: "pdf" });
    expect(checkFile(file("a.pdf", FILE_MAX_BYTES + 1))).toEqual({ ok: false, message: FILE_MESSAGES.size });
  });
});

describe("isScanPage", () => {
  it("공백을 빼고 30자 미만이면 스캔 쪽이다", () => {
    expect(isScanPage("a".repeat(29))).toBe(true);
    expect(isScanPage("a".repeat(30))).toBe(false);
    expect(isScanPage(" \n ".repeat(40) + "가".repeat(29))).toBe(true);
    expect(isScanPage("")).toBe(true);
  });
});

describe("decidePdf", () => {
  const text = "가".repeat(40);
  it("모든 쪽에 글자가 있으면 이어 붙여 글자로 읽는다", () => {
    expect(decidePdf([text, text])).toEqual({ mode: "text", text: `${text}\n\n${text}` });
  });

  it("글자 PDF는 10쪽까지 읽는다", () => {
    expect(decidePdf(Array(10).fill(text)).mode).toBe("text");
    expect(decidePdf(Array(11).fill(text))).toEqual({ mode: "error", message: FILE_MESSAGES.pages });
  });

  it("스캔 쪽이 하나라도 있으면 전체를 이미지로 읽는다 (D48)", () => {
    expect(decidePdf([text, "", text])).toEqual({ mode: "scan", pages: 3 });
  });

  it("스캔본은 5쪽까지만 읽는다", () => {
    expect(decidePdf(["", "", "", "", ""])).toEqual({ mode: "scan", pages: 5 });
    expect(decidePdf(["", "", "", "", "", ""])).toEqual({ mode: "error", message: FILE_MESSAGES.scanPages });
    expect(FILE_MESSAGES.scanPages).toBe(
      "스캔된 문서는 5쪽까지 읽을 수 있어요. 필요한 쪽만 저장해서 추가해 주세요",
    );
  });

  it("11쪽 이상이면 스캔 여부와 관계없이 쪽수 안내다", () => {
    expect(decidePdf(Array(11).fill(""))).toEqual({ mode: "error", message: FILE_MESSAGES.pages });
  });

  it("쪽이 없으면 읽을 수 없다", () => {
    expect(decidePdf([])).toEqual({ mode: "error", message: FILE_MESSAGES.broken });
  });
});

describe("limitText", () => {
  it("5,000자 이하는 그대로", () => {
    expect(limitText("가".repeat(5000))).toEqual({ text: "가".repeat(5000), truncated: false });
  });
  it("넘으면 앞 5,000자만 남기고 알린다", () => {
    const out = limitText("가".repeat(5001));
    expect(out.text).toHaveLength(5000);
    expect(out.truncated).toBe(true);
  });
  it("앞뒤 공백은 먼저 지운다", () => {
    expect(limitText("  안녕  ")).toEqual({ text: "안녕", truncated: false });
  });
});

describe("pageTextFrom", () => {
  it("줄 끝 표시가 있으면 줄바꿈, 없으면 이어 붙인다", () => {
    const items = [
      { str: "12월 9일", hasEOL: false },
      { str: "까지 제출", hasEOL: true },
      { str: "질문게시판", hasEOL: false },
    ];
    expect(pageTextFrom(items)).toBe("12월 9일까지 제출\n질문게시판");
  });
  it("글자가 아닌 항목은 건너뛴다", () => {
    expect(pageTextFrom([{ type: "beginMarkedContent" }, { str: "가", hasEOL: false }])).toBe("가");
  });
  it("본문에 없는 링크 주소는 쪽 끝에 붙인다", () => {
    const out = pageTextFrom([{ str: "신청은 여기", hasEOL: true }], [
      "https://forms.gle/abc",
      "https://forms.gle/abc",
      "ftp://x",
    ]);
    expect(out).toBe("신청은 여기\nhttps://forms.gle/abc");
  });
  it("이미 본문에 있는 주소는 다시 붙이지 않는다", () => {
    expect(pageTextFrom([{ str: "https://a.kr/x", hasEOL: false }], ["https://a.kr/x"])).toBe("https://a.kr/x");
  });
});
