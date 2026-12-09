import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeEvent, AnalyzeResult } from "@/lib/ai/protocol";
import { loadPending } from "@/lib/client/pending";
import { EXAMPLE_B } from "@/lib/examples";
import { NewNotice } from "./NewNotice";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const resize = vi.hoisted(() => vi.fn());
vi.mock("@/lib/client/resizeImage", () => ({ resizeImage: resize }));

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

  it("PDF·Word 탭은 '곧 지원돼요'이고 실행할 수 없다", async () => {
    render(<NewNotice />);
    await userEvent.click(screen.getByRole("radio", { name: "PDF·Word" }));
    expect(screen.getByText("곧 지원돼요")).toBeInTheDocument();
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

  it("5,000자 다음 글자는 입력되지 않고 안내가 뜬다", async () => {
    render(<NewNotice />);
    textbox().focus();
    await userEvent.paste("가".repeat(5001));
    expect((textbox() as HTMLTextAreaElement).value).toHaveLength(5000);
    expect(screen.getByText("5,000 / 5,000자")).toBeInTheDocument();
    expect(screen.getByText("5,000자까지 넣을 수 있어요")).toBeInTheDocument();
    await userEvent.type(textbox(), "나");
    expect((textbox() as HTMLTextAreaElement).value).toHaveLength(5000);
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
    ["TOO_MANY_ITEMS", 422, "공지가 길어서 한 번에 정리하지 못했어요. 나눠서 던져 보세요"],
    ["TEXT_TOO_LONG", 422, "이미지에 글자가 너무 많아요. 나눠서 캡처해 던져 보세요"],
    ["AI_FAILED", 502, "AI가 잠시 응답하지 않아요. 다시 시도해 주세요"],
    ["AI_TIMEOUT", 504, "시간이 너무 오래 걸렸어요. 공지를 나눠서 던져 보세요"],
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
