import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeEvent, AnalyzeResult } from "@/lib/ai/protocol";
import { loadPending } from "@/lib/client/pending";
import { EXAMPLE_B } from "@/lib/examples";
import { FILE_MESSAGES, FileReadError, type FileReading } from "@/lib/files";
import { NewNotice } from "./NewNotice";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const resize = vi.hoisted(() => vi.fn());
vi.mock("@/lib/client/resizeImage", () => ({ resizeImage: resize }));

const readFileMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/files", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/files")>()),
  readFile: readFileMock,
}));

const fetchMock = vi.fn();
const result: AnalyzeResult = { rawText: "원문", title: "특강 안내", items: [], isNotice: true };

/** 이벤트를 하나씩 직접 흘려 보낼 수 있는 응답 */
function controlled() {
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const response = new Response(new ReadableStream({ start: (c) => void (controller = c) }), { status: 200 });
  return {
    response,
    send: (event: AnalyzeEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n")),
    end: () => controller.close(),
  };
}

const streamOf = (events: AnalyzeEvent[]) =>
  new Response(events.map((e) => JSON.stringify(e) + "\n").join(""), { status: 200 });

const long = "가".repeat(30);

function setReducedMotion(reduced: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  push.mockReset();
  readFileMock.mockReset();
  resize.mockReset();
  resize.mockImplementation(async (file: File) => new File([file], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }));
  sessionStorage.clear();
  setReducedMotion(true); // 단계 최소 표시 시간은 따로 시험한다
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:fake-${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const textbox = () => screen.getByRole("textbox", { name: "공지 글" });
const submit = () => screen.getByRole("button", { name: /쭉 정리하기/ });
const png = (name: string, type = "image/png", size = 10) => new File([new Uint8Array(size)], name, { type });
const setup = () => userEvent.setup({ applyAccept: false });

describe("화면 구성 (7.3)", () => {
  it("제목의 '던질까요?'에 형광펜이 칠해진다", () => {
    render(<NewNotice />);
    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveTextContent("쭉이에게 무엇을 던질까요?");
    expect(within(title).getByText("던질까요?").tagName).toBe("MARK");
  });

  it("입력 방식 탭은 텍스트·이미지·PDF·Word이고 처음엔 텍스트가 자동 포커스다", () => {
    render(<NewNotice />);
    const tabs = screen.getByRole("radiogroup", { name: "입력 방식" });
    expect(within(tabs).getAllByRole("radio").map((r) => r.textContent)).toEqual(["텍스트", "이미지", "PDF·Word"]);
    expect(screen.getByRole("radio", { name: "텍스트" })).toBeChecked();
    expect(textbox()).toHaveFocus();
  });

  it("PDF·Word 탭은 파일을 고르기 전에는 실행할 수 없다", async () => {
    render(<NewNotice />);
    await userEvent.click(screen.getByRole("radio", { name: "PDF·Word" }));
    expect(screen.getByText(/PDF·Word 파일을 끌어다 놓거나/)).toBeInTheDocument();
    expect(submit()).toBeDisabled();
  });

  it("게스트용 안내 문구가 있다 (D3)", () => {
    render(<NewNotice />);
    expect(
      screen.getByText("🔒 입력한 공지는 분석을 위해 AI에 전송돼요. 로그인하지 않으면 이 브라우저에만 저장돼요."),
    ).toBeInTheDocument();
  });

  it("공지 날짜 칩의 기본값은 서울 기준 오늘이다 (UTC로는 전날이어도)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-08T15:10:00Z")); // 서울 12/9 00:10
    render(<NewNotice />);
    expect(screen.getByText("📅 12/9(수) 기준")).toBeInTheDocument();
  });
});

describe("텍스트 입력 (FR-01)", () => {
  it("19자면 버튼이 비활성이고 안내가 보이며, 20자면 활성이다", async () => {
    render(<NewNotice />);
    await userEvent.type(textbox(), "가".repeat(19));
    expect(submit()).toBeDisabled();
    expect(screen.getByText("조금 더 긴 공지를 넣어 주세요")).toBeInTheDocument();
    expect(screen.getByText("19 / 5,000자")).toBeInTheDocument();
    await userEvent.type(textbox(), "가");
    expect(submit()).toBeEnabled();
    expect(screen.queryByText("조금 더 긴 공지를 넣어 주세요")).toBeNull();
  });

  describe("5,000자 초과 (QUALITY 6번)", () => {
    const paste = async (count: number) => {
      render(<NewNotice />);
      textbox().focus();
      await userEvent.paste("가".repeat(count));
    };

    it("조용히 자르지 않는다: 5,200자를 붙이면 그대로 남고, 글자 수와 '나머지 200자는 빠져요' 안내가 먼저 보인다", async () => {
      await paste(5200);
      expect((textbox() as HTMLTextAreaElement).value).toHaveLength(5200);
      expect(screen.getByText("5,200 / 5,000자")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("5,000자까지만 읽어요. 나머지 200자는 빠져요");
      expect(submit()).toBeEnabled();
    });

    it("정확히 5,000자까지는 안내도 확인 창도 없이 바로 시작한다", async () => {
      fetchMock.mockResolvedValue(controlled().response);
      await paste(5000);
      expect(screen.queryByText(/까지만 읽어요/)).toBeNull();
      await userEvent.click(submit());
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it("초과한 채로 [쭉 정리하기]를 누르면 확인 창이 먼저 뜨고, 확인 전에는 보내지 않는다", async () => {
      await paste(5200);
      await userEvent.click(submit());
      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveTextContent("5,000자까지만 읽어요. 나머지 200자는 빠져요");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("[취소]하면 보내지 않고 글은 그대로다(고쳐서 줄일 수 있다)", async () => {
      await paste(5200);
      await userEvent.click(submit());
      await userEvent.click(screen.getByRole("button", { name: "취소" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
      expect((textbox() as HTMLTextAreaElement).value).toHaveLength(5200);
    });

    it("[이대로 정리하기]를 누르면 앞 5,000자만 보내고 진행한다", async () => {
      fetchMock.mockResolvedValue(controlled().response);
      await paste(5200);
      await userEvent.click(submit());
      await userEvent.click(screen.getByRole("button", { name: "이대로 정리하기" }));
      expect(fetchMock).toHaveBeenCalledOnce();
      expect((fetchMock.mock.calls[0][1].body as FormData).get("text")).toBe("가".repeat(5000));
    });

    it("Ctrl+Enter로 시작해도 같은 확인을 거친다", async () => {
      await paste(5200);
      await userEvent.keyboard("{Control>}{Enter}{/Control}");
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("글을 5,000자 이하로 줄이면 안내가 사라진다", async () => {
      await paste(5200);
      expect(screen.getByText(/까지만 읽어요/)).toBeInTheDocument();
      // 글자를 200번 지우는 키 입력은 5천 자짜리 입력칸을 200번 다시 그려 느리다(시간 초과의 원인). 줄어든 값 한 번으로 바꾼다
      fireEvent.change(textbox(), { target: { value: "가".repeat(5000) } });
      expect(screen.queryByText(/까지만 읽어요/)).toBeNull();
    });
  });

  it("Ctrl+Enter와 ⌘+Enter로 분석을 시작한다", async () => {
    fetchMock.mockResolvedValue(controlled().response);
    const first = render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    expect(fetchMock).toHaveBeenCalledOnce();
    first.unmount();

    fetchMock.mockClear();
    fetchMock.mockResolvedValue(controlled().response);
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.keyboard("{Meta>}{Enter}{/Meta}");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("20자 미만이면 Ctrl+Enter도 시작하지 않는다", async () => {
    render(<NewNotice />);
    await userEvent.type(textbox(), "짧아요");
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("[예시 공지 넣기]는 예시 B(구글폼 링크 포함)를 채운다", async () => {
    render(<NewNotice />);
    await userEvent.click(screen.getByRole("button", { name: "예시 공지 넣기" }));
    expect((textbox() as HTMLTextAreaElement).value).toBe(EXAMPLE_B);
    expect(EXAMPLE_B).toContain("https://forms.gle/sowhat-demo");
    expect(submit()).toBeEnabled();
  });

  it("[예시 공지 넣기]는 이미지 탭에서도 텍스트 탭으로 돌려 채운다", async () => {
    render(<NewNotice />);
    await userEvent.click(screen.getByRole("radio", { name: "이미지" }));
    await userEvent.click(screen.getByRole("button", { name: "예시 공지 넣기" }));
    expect(screen.getByRole("radio", { name: "텍스트" })).toBeChecked();
    expect((textbox() as HTMLTextAreaElement).value).toBe(EXAMPLE_B);
  });

  it("탭을 바꿨다 돌아와도 입력 내용이 남는다", async () => {
    render(<NewNotice />);
    await userEvent.type(textbox(), "남아야 하는 공지 내용입니다 정말로");
    await userEvent.click(screen.getByRole("radio", { name: "이미지" }));
    await userEvent.click(screen.getByRole("radio", { name: "텍스트" }));
    expect((textbox() as HTMLTextAreaElement).value).toBe("남아야 하는 공지 내용입니다 정말로");
  });

  it("입력란은 줄노트 모양이다", () => {
    render(<NewNotice />);
    expect(textbox()).toHaveClass("ruled");
  });
});

describe("이미지 입력 (FR-02)", () => {
  const imageTab = async () => {
    const user = setup();
    render(<NewNotice />);
    await user.click(screen.getByRole("radio", { name: "이미지" }));
    return user;
  };
  const input = () => screen.getByLabelText(/이미지를 끌어다 놓거나/);

  it("0장이면 실행할 수 없다", async () => {
    await imageTab();
    expect(submit()).toBeDisabled();
  });

  it("3장을 올리면 1~3 번호가 붙고, 4장째는 거부 문구와 함께 추가되지 않는다", async () => {
    const user = await imageTab();
    await user.upload(input(), [png("a.png"), png("b.png"), png("c.png")]);
    expect(screen.getAllByRole("img").map((img) => img.getAttribute("alt"))).toEqual(["1번 이미지", "2번 이미지", "3번 이미지"]);
    expect(submit()).toBeEnabled();

    await user.upload(input(), png("d.png"));
    expect(screen.getAllByRole("img")).toHaveLength(3);
    expect(screen.getByText("최대 3장까지 올릴 수 있어요")).toBeInTheDocument();
  });

  it("다른 형식과 10MB 초과는 그 파일만 거부하고 안내한다", async () => {
    const user = await imageTab();
    await user.upload(input(), [png("a.heic", "image/heic"), png("big.png", "image/png", 10 * 1024 * 1024 + 1), png("ok.png")]);
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByText("PNG, JPG, WEBP 파일만 올릴 수 있어요")).toBeInTheDocument();
    expect(screen.getByText("이미지는 장당 10MB까지 올릴 수 있어요")).toBeInTheDocument();
  });

  it("✕로 지우면 번호가 다시 매겨지고, 안내 문구도 사라진다", async () => {
    const user = await imageTab();
    await user.upload(input(), [png("a.png"), png("b.png")]);
    await user.upload(input(), png("x.gif", "image/gif"));
    expect(screen.getByText("PNG, JPG, WEBP 파일만 올릴 수 있어요")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "1번 이미지 삭제" }));
    expect(screen.getAllByRole("img").map((i) => i.getAttribute("alt"))).toEqual(["1번 이미지"]);
    expect(screen.queryByText("PNG, JPG, WEBP 파일만 올릴 수 있어요")).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("끌어다 놓기와 붙여넣기(Ctrl/⌘+V)로도 올린다", async () => {
    await imageTab();
    fireEvent.drop(screen.getByTestId("image-dropzone"), { dataTransfer: { files: [png("drop.png")] } });
    expect(screen.getAllByRole("img")).toHaveLength(1);
    fireEvent.paste(window, { clipboardData: { files: [png("paste.png")] } });
    expect(screen.getAllByRole("img")).toHaveLength(2);
  });

  it("이미지 탭이 아니면 붙여넣어도 이미지를 받지 않는다", () => {
    render(<NewNotice />);
    fireEvent.paste(window, { clipboardData: { files: [png("paste.png")] } });
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });

  it("실행하면 줄인 이미지를 올린 순서대로 보낸다", async () => {
    fetchMock.mockResolvedValue(streamOf([{ stage: "done", result }]));
    const user = await imageTab();
    await user.upload(input(), [png("a.png"), png("b.png")]);
    await user.click(submit());
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect((form.getAll("images") as File[]).map((f) => f.name)).toEqual(["a.jpg", "b.jpg"]);
    expect(resize).toHaveBeenCalledTimes(2);
  });

  it("끌어다 놓는 칸과 파일 선택은 키보드로 쓸 수 있다", async () => {
    await imageTab();
    expect(input()).not.toHaveAttribute("tabindex", "-1");
    expect(screen.getByTestId("image-dropzone").className).toContain("focus-within:outline");
  });
});

describe("PDF·Word 입력 (FR-03)", () => {
  const pdfFile = (name = "공지.pdf") => new File(["%PDF"], name, { type: "application/pdf" });
  const text = (over: Partial<Extract<FileReading, { kind: "text" }>> = {}): FileReading => ({
    kind: "text",
    source: "pdf",
    text: "가".repeat(60),
    truncated: false,
    pages: 2,
    ...over,
  });
  const fileTab = async () => {
    const user = setup();
    render(<NewNotice />);
    await user.click(screen.getByRole("radio", { name: "PDF·Word" }));
    return user;
  };
  const fileInput = () => screen.getByLabelText("PDF·Word 파일 선택");

  it("고른 파일의 이름과 쪽수·글자 수를 보여 준다", async () => {
    readFileMock.mockResolvedValue(text());
    const user = await fileTab();
    await user.upload(fileInput(), pdfFile("특강 안내.pdf"));
    const card = await screen.findByTestId("file-card");
    expect(card).toHaveTextContent("특강 안내.pdf");
    expect(card).toHaveTextContent("2쪽 · 글자 60자");
    expect(submit()).toBeEnabled();
  });

  it("글자 PDF는 읽은 글을 text로 보내고 source는 pdf로 저장한다", async () => {
    fetchMock.mockResolvedValue(streamOf([{ stage: "done", result }]));
    readFileMock.mockResolvedValue(text());
    const user = await fileTab();
    await user.upload(fileInput(), pdfFile());
    await user.click(await screen.findByRole("button", { name: /쭉 정리하기/ }).then((b) => (expect(b).toBeEnabled(), b)));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get("text")).toBe("가".repeat(60));
    expect(form.has("images")).toBe(false);
    expect(form.has("file")).toBe(false);
    const id = push.mock.calls[0][0].split("/").pop();
    expect(loadPending(id)?.source).toBe("pdf");
  });

  it("Word는 source가 docx다", async () => {
    fetchMock.mockResolvedValue(streamOf([{ stage: "done", result }]));
    readFileMock.mockResolvedValue(text({ source: "docx", pages: null }));
    const user = await fileTab();
    await user.upload(fileInput(), new File(["PK"], "공지.docx"));
    expect(await screen.findByTestId("file-card")).toHaveTextContent("글자 60자");
    await user.click(submit());
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(loadPending(push.mock.calls[0][0].split("/").pop())?.source).toBe("docx");
  });

  it("스캔 PDF는 쪽 이미지를 source=pdf로 보내고 원문은 이미지에서 읽은 것으로 저장한다", async () => {
    fetchMock.mockResolvedValue(streamOf([{ stage: "done", result }]));
    const pages = [1, 2, 3].map((n) => new File(["j"], `page-${n}.jpg`, { type: "image/jpeg" }));
    const render_ = vi.fn().mockResolvedValue(pages);
    readFileMock.mockResolvedValue({ kind: "scan", pages: 3, render: render_ } satisfies FileReading);
    const user = await fileTab();
    await user.upload(fileInput(), pdfFile("스캔.pdf"));
    expect(await screen.findByTestId("file-card")).toHaveTextContent("3쪽 · 스캔본이라 이미지로 읽어요");
    await user.click(submit());
    await waitFor(() => expect(push).toHaveBeenCalled());
    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get("source")).toBe("pdf");
    expect((form.getAll("images") as File[]).map((f) => f.name)).toEqual(["page-1.jpg", "page-2.jpg", "page-3.jpg"]);
    expect(form.has("text")).toBe(false);
    expect(resize).not.toHaveBeenCalled(); // 이미 줄여서 그렸다
    expect(loadPending(push.mock.calls[0][0].split("/").pop())?.source).toBe("image");
  });

  it("쪽 이미지를 만들지 못하면 안내하고 입력 화면에 남는다", async () => {
    readFileMock.mockResolvedValue({
      kind: "scan",
      pages: 1,
      render: vi.fn().mockRejectedValue(new FileReadError(FILE_MESSAGES.tooBig)),
    } satisfies FileReading);
    const user = await fileTab();
    await user.upload(fileInput(), pdfFile());
    await user.click(await screen.findByTestId("file-card").then(() => submit()));
    expect(await screen.findByRole("alert")).toHaveTextContent(FILE_MESSAGES.tooBig);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("file-card")).toBeInTheDocument();
  });

  it("읽지 못한 파일은 이유를 보여 주고 실행할 수 없다", async () => {
    readFileMock.mockRejectedValue(new FileReadError(FILE_MESSAGES.password));
    const user = await fileTab();
    await user.upload(fileInput(), pdfFile());
    expect(await screen.findByText("암호가 걸린 파일은 열 수 없어요")).toBeInTheDocument();
    expect(screen.queryByTestId("file-card")).toBeNull();
    expect(submit()).toBeDisabled();
  });

  it("5,000자를 넘어 잘렸으면 '앞부분만 정리했어요'를 알린다", async () => {
    readFileMock.mockResolvedValue(text({ text: "가".repeat(5000), truncated: true }));
    const user = await fileTab();
    await user.upload(fileInput(), pdfFile());
    expect(await screen.findByText("앞부분만 정리했어요")).toBeInTheDocument();
  });

  it("지우면 다시 실행할 수 없다. 탭을 바꿨다 와도 고른 파일은 남는다", async () => {
    readFileMock.mockResolvedValue(text());
    const user = await fileTab();
    await user.upload(fileInput(), pdfFile("공지.pdf"));
    await screen.findByTestId("file-card");
    await user.click(screen.getByRole("radio", { name: "텍스트" }));
    await user.click(screen.getByRole("radio", { name: "PDF·Word" }));
    expect(screen.getByTestId("file-card")).toHaveTextContent("공지.pdf");
    await user.click(screen.getByRole("button", { name: "공지.pdf 지우기" }));
    expect(screen.queryByTestId("file-card")).toBeNull();
    expect(submit()).toBeDisabled();
  });

  it("끌어다 놓아도 읽는다", async () => {
    readFileMock.mockResolvedValue(text());
    await fileTab();
    fireEvent.drop(screen.getByTestId("file-dropzone"), { dataTransfer: { files: [pdfFile("drop.pdf")] } });
    expect(await screen.findByTestId("file-card")).toHaveTextContent("drop.pdf");
    expect(readFileMock).toHaveBeenCalledOnce();
  });

  it("먼저 고른 파일이 늦게 읽혀도 나중에 고른 파일을 덮어쓰지 않는다", async () => {
    let finishFirst!: (reading: FileReading) => void;
    readFileMock
      .mockReturnValueOnce(new Promise<FileReading>((done) => (finishFirst = done)))
      .mockResolvedValueOnce(text());
    const user = await fileTab();
    await user.upload(fileInput(), pdfFile("첫째.pdf"));
    await user.upload(fileInput(), pdfFile("둘째.pdf"));
    expect(await screen.findByTestId("file-card")).toHaveTextContent("둘째.pdf");
    await act(async () => finishFirst(text()));
    expect(screen.getByTestId("file-card")).toHaveTextContent("둘째.pdf");
  });
});

describe("분석 중 (FR-13)", () => {
  it("단계 이벤트에 따라 진행 표시가 실시간으로 바뀐다", async () => {
    const stream = controlled();
    fetchMock.mockResolvedValue(stream.response);
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());

    const steps = () => screen.getAllByRole("listitem").map((li) => li.dataset.state);
    expect(screen.getByText("쭉이가 중요한 곳에 줄 치는 중…")).toBeInTheDocument();
    expect(textbox).toThrow(); // 입력 화면은 가려진다

    await act(async () => stream.send({ stage: "read" }));
    expect(steps()).toEqual(["done", "active", "todo"]); // 텍스트는 글자 읽기가 바로 완료
    await act(async () => stream.send({ stage: "extract" }));
    expect(steps()).toEqual(["done", "active", "todo"]);
    await act(async () => stream.send({ stage: "verify" }));
    expect(steps()).toEqual(["done", "done", "active"]);
  });

  it("완료가 먼저 와도 남은 단계를 0.4초씩 보여 준 뒤 이동한다", async () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(streamOf([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result }]));
    render(<NewNotice />);
    // user-event는 가짜 타이머에서 멈추므로 fireEvent를 쓴다
    fireEvent.change(textbox(), { target: { value: long } });
    fireEvent.click(submit());
    const steps = () => screen.getAllByRole("listitem").map((li) => li.dataset.state);

    await act(async () => void (await vi.advanceTimersByTimeAsync(300)));
    expect(steps()).toEqual(["done", "active", "todo"]);
    expect(push).not.toHaveBeenCalled();
    await act(async () => void (await vi.advanceTimersByTimeAsync(150))); // 450ms
    expect(steps()).toEqual(["done", "done", "active"]);
    await act(async () => void (await vi.advanceTimersByTimeAsync(300))); // 750ms
    expect(push).not.toHaveBeenCalled();
    await act(async () => void (await vi.advanceTimersByTimeAsync(100))); // 850ms
    expect(push).toHaveBeenCalledOnce();
  });

  it("동작 줄이기가 켜져 있으면 기다리지 않고 바로 이동한다", async () => {
    fetchMock.mockResolvedValue(streamOf([{ stage: "read" }, { stage: "extract" }, { stage: "verify" }, { stage: "done", result }]));
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());
    await waitFor(() => expect(push).toHaveBeenCalledOnce(), { timeout: 300 });
  });

  it("끝나면 결과를 임시로 들고 /notice/[임시 id]로 이동한다", async () => {
    fetchMock.mockResolvedValue(streamOf([{ stage: "read" }, { stage: "done", result }]));
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());

    await waitFor(() => expect(push).toHaveBeenCalledOnce());
    const [path] = push.mock.calls[0];
    expect(path).toMatch(/^\/notice\/[\w-]{10}$/);
    const pending = loadPending(path.split("/").pop());
    expect(pending?.result).toEqual(result);
    expect(pending).toMatchObject({ source: "text" });
    expect(pending?.noticeDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("고른 공지 날짜를 함께 보낸다", async () => {
    fetchMock.mockResolvedValue(controlled().response);
    render(<NewNotice />);
    fireEvent.change(screen.getByLabelText("공지 날짜"), { target: { value: "2026-11-30" } });
    expect(screen.getByText("📅 11/30(월) 기준")).toBeInTheDocument();
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());
    expect((fetchMock.mock.calls[0][1].body as FormData).get("noticeDate")).toBe("2026-11-30");
  });

  it("[취소]하면 요청을 멈추고 입력 화면으로 돌아오며 내용이 그대로다", async () => {
    let signal!: AbortSignal;
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) => {
          signal = init.signal!;
          signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());
    await userEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(signal.aborted).toBe(true);
    expect((textbox() as HTMLTextAreaElement).value).toBe(long);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("오류 처리 (FR-12 · D18)", () => {
  it.each([
    ["TOO_MANY_ITEMS", 422, "공지가 길어서 한 번에 정리하지 못했어요. 나눠서 추가해 보세요"],
    ["TEXT_TOO_LONG", 422, "이미지에 글자가 너무 많아요. 나눠서 캡처해 추가해 보세요"],
    ["AI_FAILED", 502, "AI가 잠시 응답하지 않아요. 다시 시도해 주세요"],
    ["AI_TIMEOUT", 504, "시간이 너무 오래 걸렸어요. 공지를 나눠서 추가해 보세요"],
  ] as const)("스트림 오류 %s는 message를 그대로 보여 주고 입력을 보존한다", async (code, status, message) => {
    fetchMock.mockResolvedValue(streamOf([{ stage: "read" }, { stage: "error", status, code, message }]));
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect((textbox() as HTMLTextAreaElement).value).toBe(long);
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("시작 전 오류(429)의 문구도 그대로 보여 준다", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ code: "RATE_LIMITED", message: "12초 후 다시 시도해 주세요", retryAfter: 12 }, { status: 429 }),
    );
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());
    expect(await screen.findByRole("alert")).toHaveTextContent("12초 후 다시 시도해 주세요");
  });

  it("[다시 시도]는 같은 입력으로 다시 요청하고, 성공하면 이동한다", async () => {
    fetchMock
      .mockResolvedValueOnce(streamOf([{ stage: "error", status: 502, code: "AI_FAILED", message: "AI가 잠시 응답하지 않아요. 다시 시도해 주세요" }]))
      .mockResolvedValueOnce(streamOf([{ stage: "done", result }]));
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(push).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[1][1].body as FormData).get("text")).toBe(long);
  });

  it("글을 고치면 이전 오류 안내는 사라진다", async () => {
    fetchMock.mockResolvedValue(streamOf([{ stage: "error", status: 502, code: "AI_FAILED", message: "AI가 잠시 응답하지 않아요. 다시 시도해 주세요" }]));
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());
    await screen.findByRole("alert");
    await userEvent.type(textbox(), "더");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("네트워크 오류는 연결 확인 문구, 이미지도 입력이 보존된다", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const user = setup();
    render(<NewNotice />);
    await user.click(screen.getByRole("radio", { name: "이미지" }));
    await user.upload(screen.getByLabelText(/이미지를 끌어다 놓거나/), png("a.png"));
    await user.click(submit());
    expect(await screen.findByRole("alert")).toHaveTextContent("인터넷 연결을 확인하고 다시 시도해 주세요");
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("이미지를 줄이지 못하면 안내하고 요청하지 않는다", async () => {
    resize.mockRejectedValue(new Error("이미지를 처리하지 못했어요"));
    const user = setup();
    render(<NewNotice />);
    await user.click(screen.getByRole("radio", { name: "이미지" }));
    await user.upload(screen.getByLabelText(/이미지를 끌어다 놓거나/), png("a.png"));
    await user.click(submit());
    expect(await screen.findByRole("alert")).toHaveTextContent("이미지를 처리하지 못했어요");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("예시 체험 (FR-23)", () => {
  it("initialExample이면 예시 B가 채워진 채로 열린다", () => {
    render(<NewNotice initialExample />);
    expect(textbox()).toHaveValue(EXAMPLE_B);
    expect(submit()).toBeEnabled();
  });

  it("예시 분석이 실패하면 미리 저장한 결과로 이동하고 '예시 결과' 표시를 남긴다", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 502 }));
    render(<NewNotice initialExample />);
    await userEvent.click(submit());

    await waitFor(() => expect(push).toHaveBeenCalledOnce());
    const pending = loadPending(push.mock.calls[0][0].split("/").pop());
    expect(pending).toMatchObject({ example: true, source: "text" });
    expect(pending?.result.items.length).toBe(7);
  });

  it("내 공지는 실패해도 예시 결과로 바꿔치지 않는다", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 502 }));
    render(<NewNotice />);
    await userEvent.type(textbox(), long);
    await userEvent.click(submit());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("다른 앱에서 공유로 받은 글 (D57)", () => {
  const open = (query: string) => window.history.pushState({ keep: 1 }, "", `/new${query}`);
  afterEach(() => window.history.pushState(null, "", "/"));

  it("text·title·url이 입력칸에 채워지고 '공유로 받은 내용이에요'가 보인다. 자동으로 분석하지 않는다", async () => {
    open("?" + new URLSearchParams({ title: "특강 안내", text: "금요일 19시까지 신청해 주세요", url: "https://example.com/a" }));
    render(<NewNotice />);
    await waitFor(() =>
      expect(textbox()).toHaveValue("특강 안내\n금요일 19시까지 신청해 주세요\nhttps://example.com/a"),
    );
    expect(screen.getByText("공유로 받은 내용이에요")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(submit()).toBeEnabled(); // 사용자가 [쭉 정리하기]를 눌러야 시작한다
  });

  it("채운 뒤 주소창에서 공유 내용을 지운다(history.replaceState). 다른 쿼리와 history state는 남긴다", async () => {
    const replace = vi.spyOn(window.history, "replaceState");
    open("?" + new URLSearchParams({ text: "비밀 공지 내용 ".repeat(5), example: "x" }));
    render(<NewNotice />);
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(window.location.search).toBe("?example=x");
    expect(window.location.href).not.toContain("text=");
    expect(window.history.state).toEqual({ keep: 1 });
    replace.mockRestore();
  });

  it("5,000자가 넘는 글도 채우고, 기존 규칙(글자 수 경고)을 그대로 쓴다", async () => {
    open("?" + new URLSearchParams({ text: "가".repeat(5200) }));
    render(<NewNotice />);
    await waitFor(() => expect((textbox() as HTMLTextAreaElement).value).toHaveLength(5200));
    expect(screen.getByText("5,000자까지만 읽어요. 나머지 200자는 빠져요")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("url만 오면 입력칸은 비어 있고 안내를 보여 준다(링크는 열지 않는다)", async () => {
    open("?" + new URLSearchParams({ url: "https://example.com/a" }));
    render(<NewNotice />);
    expect(
      await screen.findByText("링크만 받았어요. 공지를 캡처해서 [+ 새 공지]에 올리거나 내용을 붙여 넣어 주세요"),
    ).toBeInTheDocument();
    expect(textbox()).toHaveValue("");
    expect(screen.queryByText("공유로 받은 내용이에요")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
  });

  it("공유로 온 게 아니면 아무것도 보이지 않는다", () => {
    render(<NewNotice />);
    expect(screen.queryByText("공유로 받은 내용이에요")).toBeNull();
    expect(screen.queryByText(/링크만 받았어요/)).toBeNull();
  });

  it("사용자가 글을 고치면 계속 고칠 수 있다(채운 값이 다시 덮어쓰지 않는다)", async () => {
    open("?" + new URLSearchParams({ text: "받은 글 ".repeat(8) }));
    render(<NewNotice />);
    await waitFor(() => expect(textbox()).not.toHaveValue(""));
    fireEvent.change(textbox(), { target: { value: "고친 글 ".repeat(8) } });
    expect(textbox()).toHaveValue("고친 글 ".repeat(8));
  });
});
