import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FILE_MESSAGES } from "./rules";

const getDocument = vi.fn();
const convertToHtml = vi.fn();
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: (arg: unknown) => getDocument(arg),
}));
vi.mock("mammoth/mammoth.browser", () => ({ convertToHtml: (arg: unknown) => convertToHtml(arg) }));

import { FileReadError, readFile } from "./read";

interface FakePage {
  text: string;
  links?: string[];
}
const destroy = vi.fn();

function fakeDoc(pages: FakePage[]) {
  return {
    numPages: pages.length,
    loadingTask: { destroy },
    getPage: async (number: number) => {
      const page = pages[number - 1];
      return {
        getTextContent: async () => ({ items: [{ str: page.text, hasEOL: false }] }),
        getAnnotations: async () => (page.links ?? []).map((url) => ({ subtype: "Link", url })),
        getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
        render: () => ({ promise: Promise.resolve() }),
        cleanup: vi.fn(),
      };
    },
  };
}
const openWith = (pages: FakePage[]) => getDocument.mockReturnValue({ promise: Promise.resolve(fakeDoc(pages)) });

const pdf = (name = "공지.pdf") => new File(["%PDF"], name, { type: "application/pdf" });
const docx = (name = "공지.docx") => new File(["PK"], name);
const long = "가".repeat(60);

beforeEach(() => {
  getDocument.mockReset();
  convertToHtml.mockReset();
  destroy.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("readFile: 거부 (FR-03)", () => {
  it(".hwp는 바꿔서 올리라고 한다", async () => {
    await expect(readFile(new File(["x"], "a.hwp"))).rejects.toThrow(FILE_MESSAGES.legacy);
    expect(getDocument).not.toHaveBeenCalled();
  });

  it("암호 PDF", async () => {
    getDocument.mockReturnValue({ promise: Promise.reject(Object.assign(new Error("pw"), { name: "PasswordException" })) });
    await expect(readFile(pdf())).rejects.toThrow(FILE_MESSAGES.password);
  });

  it("깨진 PDF", async () => {
    getDocument.mockReturnValue({ promise: Promise.reject(new Error("bad")) });
    await expect(readFile(pdf())).rejects.toBeInstanceOf(FileReadError);
    await expect(readFile(pdf())).rejects.toThrow(FILE_MESSAGES.broken);
  });

  it("10쪽을 넘으면 글을 읽지 않고 거부한다", async () => {
    openWith(Array.from({ length: 11 }, () => ({ text: long })));
    await expect(readFile(pdf())).rejects.toThrow(FILE_MESSAGES.pages);
    expect(destroy).toHaveBeenCalled();
  });

  it("스캔본이 6쪽이면 5쪽 안내", async () => {
    openWith(Array.from({ length: 6 }, () => ({ text: "" })));
    await expect(readFile(pdf())).rejects.toThrow(FILE_MESSAGES.scanPages);
  });
});

describe("readFile: 글자 PDF", () => {
  it("쪽 글을 이어 붙이고 쪽수를 알려 준다", async () => {
    openWith([{ text: long }, { text: long + "끝" }]);
    const reading = await readFile(pdf());
    expect(reading).toMatchObject({ kind: "text", source: "pdf", pages: 2, truncated: false });
    expect(reading.kind === "text" && reading.text).toBe(`${long}\n\n${long}끝`);
  });

  it("링크 주소를 쪽 끝에 붙인다", async () => {
    openWith([{ text: long, links: ["https://forms.gle/abc"] }]);
    const reading = await readFile(pdf());
    expect(reading.kind === "text" && reading.text).toBe(`${long}\nhttps://forms.gle/abc`);
  });

  it("5,000자가 넘으면 앞부분만 쓰고 알린다", async () => {
    openWith(Array.from({ length: 4 }, () => ({ text: "나".repeat(1500) })));
    const reading = await readFile(pdf());
    expect(reading.kind === "text" && reading.text).toHaveLength(5000);
    expect(reading).toMatchObject({ truncated: true });
  });

  it("worker 주소를 한 번 정한다", async () => {
    openWith([{ text: long }]);
    await readFile(pdf());
    const pdfjs = await import("pdfjs-dist");
    expect(pdfjs.GlobalWorkerOptions.workerSrc).toContain("pdf.worker");
  });
});

describe("readFile: 스캔 PDF (D48)", () => {
  function stubCanvas(sizeOf: (width: number, quality: number) => number) {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done, _type, quality) {
      done(new Blob([new Uint8Array(sizeOf(this.width, Number(quality)))], { type: "image/jpeg" }));
    });
  }

  it("글자 쪽이 섞여 있어도 스캔 쪽이 있으면 전체를 이미지로 읽는다", async () => {
    openWith([{ text: long }, { text: "" }, { text: long }]);
    const reading = await readFile(pdf());
    expect(reading).toMatchObject({ kind: "scan", pages: 3 });
  });

  it("쪽마다 JPEG 파일을 만든다", async () => {
    openWith([{ text: "" }, { text: "" }]);
    stubCanvas(() => 1000);
    const reading = await readFile(pdf());
    if (reading.kind !== "scan") throw new Error("scan이어야 한다");
    const files = await reading.render();
    expect(files.map((f) => [f.name, f.type])).toEqual([
      ["page-1.jpg", "image/jpeg"],
      ["page-2.jpg", "image/jpeg"],
    ]);
  });

  it("합계가 3.5MB를 넘으면 더 작게 다시 그려 3.5MB 안으로 맞춘다", async () => {
    openWith([{ text: "" }, { text: "" }, { text: "" }]);
    stubCanvas((width) => width * 1500);
    const reading = await readFile(pdf());
    if (reading.kind !== "scan") throw new Error("scan이어야 한다");
    const files = await reading.render();
    expect(files.reduce((sum, f) => sum + f.size, 0)).toBeLessThanOrEqual(3.5 * 1024 * 1024);
  });

  it("가장 작게 줄여도 넘으면 용량 안내", async () => {
    openWith([{ text: "" }]);
    stubCanvas(() => 4 * 1024 * 1024);
    const reading = await readFile(pdf());
    if (reading.kind !== "scan") throw new Error("scan이어야 한다");
    await expect(reading.render()).rejects.toThrow(FILE_MESSAGES.tooBig);
  });
});

describe("readFile: Word", () => {
  it("표는 '칸 | 칸'으로 읽는다", async () => {
    convertToHtml.mockResolvedValue({
      value:
        "<p>12월 공지입니다. 아래 표를 확인해 주세요.</p><table><tr><td>항목</td><td>마감</td></tr><tr><td>보고서</td><td>12월 9일</td></tr></table>",
    });
    const reading = await readFile(docx());
    expect(reading).toMatchObject({ kind: "text", source: "docx", pages: null, truncated: false });
    expect(reading.kind === "text" && reading.text).toBe(
      "12월 공지입니다. 아래 표를 확인해 주세요.\n항목 | 마감\n보고서 | 12월 9일",
    );
  });

  it("글이 20자 미만이면 글자를 못 찾았다고 한다", async () => {
    convertToHtml.mockResolvedValue({ value: "<p>짧음</p>" });
    await expect(readFile(docx())).rejects.toThrow(FILE_MESSAGES.empty);
  });

  it("깨진 파일", async () => {
    convertToHtml.mockRejectedValue(new Error("zip"));
    await expect(readFile(docx())).rejects.toThrow(FILE_MESSAGES.broken);
  });
});
