import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatEvent, ChatRequest } from "@/lib/chat/protocol";
import { todayInSeoul } from "@/lib/core/dates";
import type { Item, Notice } from "@/lib/core/types";
import { getRepository } from "@/lib/store";
import { AskScreen } from "./AskScreen";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const repository = getRepository();
const TODAY = todayInSeoul();

const RAW = "금요일까지 과제를 내세요. 늦으면 감점입니다. 특강은 3층 세미나실에서 합니다.";
const at = (quote: string) => ({ quote, start: RAW.indexOf(quote), end: RAW.indexOf(quote) + quote.length });
function item(p: Partial<Item> & Pick<Item, "id" | "type" | "text">): Item {
  return { evidence: null, needsReview: false, reviewReasons: [], origin: "ai", done: false, memo: { links: [], facts: [] }, ...p };
}
const NOTICE: Notice = {
  id: "n1",
  title: "과제 공지",
  rawText: RAW,
  noticeDate: TODAY,
  createdAt: "2026-12-08T01:00:00.000Z",
  updatedAt: "2026-12-08T01:00:00.000Z",
  source: "text",
  items: [
    item({ id: "d1", type: "deadline", text: "과제 제출", due: { date: TODAY, time: "23:59", raw: "" }, evidence: at("과제를 내세요") }),
    item({ id: "r1", type: "risk", text: "늦으면 감점", evidence: at("늦으면 감점입니다") }),
  ],
};

function reply(...events: ChatEvent[]) {
  return new Response(events.map((e) => JSON.stringify(e)).join("\n") + "\n", { headers: { "Content-Type": "application/x-ndjson" } });
}
const done = (text: string, item_ids: string[] = [], citations: { notice_id: string; quote: string }[] = []): ChatEvent => ({
  stage: "done",
  result: { text, item_ids, citations },
});

let fetchMock: ReturnType<typeof vi.fn>;
const sent = (n = 0) => JSON.parse(fetchMock.mock.calls[n][1].body as string) as ChatRequest;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockClear();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

async function renderWithNotice() {
  await repository.save(NOTICE);
  render(<AskScreen />);
  await screen.findByRole("textbox", { name: "쭉이에게 질문" });
  await waitFor(() => expect(screen.getByRole("textbox", { name: "쭉이에게 질문" })).toBeEnabled());
}
const box = () => screen.getByRole("textbox", { name: "쭉이에게 질문" });

describe("공지가 없을 때", () => {
  it("'아직 추가한 공지가 없어요'와 [＋ 새 공지], 입력은 막혀 있다", async () => {
    render(<AskScreen />);
    expect(await screen.findByText("아직 추가한 공지가 없어요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "＋ 새 공지" })).toHaveAttribute("href", "/new");
    expect(box()).toBeDisabled();
    expect(screen.queryByText("이렇게 물어볼 수 있어요")).toBeNull();
  });
});

describe("첫 화면", () => {
  it("쭉이·제목·추천 질문 4개(오늘 마감이 있으면 맨 위)·한계 안내·입력 안내", async () => {
    await renderWithNotice();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("내 일정, 쭉이에게 물어봐 주세요");
    const list = screen.getByRole("heading", { name: "이렇게 물어볼 수 있어요" }).parentElement!;
    const buttons = within(list).getAllByRole("button").map((b) => b.textContent);
    expect(buttons).toEqual(["오늘 끝내야 할 거 뭐야?", "이번 주 마감 알려줘", "놓치면 안 되는 거 있어?", "과제 공지에서 뭘 해야 해?"]);
    expect(box()).toHaveAttribute("placeholder", "쭉이에게 물어봐 주세요 · 예) 다음 주 화요일에 뭐 있어?");
    expect(screen.getByText("쭉이는 내가 추가한 공지 안에서만 답해요. 중요한 내용은 출처를 눌러 확인해 주세요.")).toBeInTheDocument();
  });

  it("[묻기] 탭이 현재 페이지로 표시된다", async () => {
    await renderWithNotice();
    const links = screen.getAllByRole("link", { name: /쭉이에게 묻기|묻기/ });
    expect(links.some((l) => l.getAttribute("aria-current") === "page")).toBe(true);
  });
});

describe("질문과 답", () => {
  it("추천 질문을 누르면 바로 묻고, 답 아래 카드는 저장된 데이터로 그려진다", async () => {
    fetchMock.mockResolvedValue(reply({ stage: "search" }, done("오늘 끝낼 건 1개예요", ["d1"])));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.click(screen.getByRole("button", { name: "오늘 끝내야 할 거 뭐야?" }));

    expect(await screen.findByText("오늘 끝낼 건 1개예요")).toBeInTheDocument();
    expect(screen.getByText("오늘 끝내야 할 거 뭐야?", { selector: "p" })).toBeInTheDocument(); // 내 말풍선
    const cards = screen.getByRole("list", { name: "관련 할 일" });
    expect(within(cards).getByText("과제 제출")).toBeInTheDocument(); // AI가 쓴 글이 아니라 저장된 문장
    expect(within(cards).getAllByText(/23:59/).length).toBeGreaterThan(0);
    expect(within(cards).getByText("출처 · 과제 공지")).toBeInTheDocument();
  });

  it("요청에는 항목 요약 전체와 질문과 가까운 공지의 원문만 실린다", async () => {
    fetchMock.mockResolvedValue(reply(done("네")));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "과제 언제까지야?{Enter}");
    await screen.findByText("네");
    const body = sent();
    expect(body.question).toBe("과제 언제까지야?");
    expect(body.items?.map((i) => i.id)).toEqual(["d1", "r1"]);
    expect(body.notices).toEqual([{ id: "n1", rawText: RAW }]);
  });

  it("관련 없는 질문이면 원문은 보내지 않는다", async () => {
    fetchMock.mockResolvedValue(reply(done("네")));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "날씨 어때{Enter}");
    await screen.findByText("네");
    expect(sent().notices).toEqual([]);
  });

  it("카드의 체크박스로 완료하면 저장된다", async () => {
    fetchMock.mockResolvedValue(reply(done("1개예요", ["d1"])));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "마감{Enter}");
    await user.click(await screen.findByRole("checkbox", { name: "과제 제출 완료" }));
    await waitFor(async () => expect((await repository.get("n1"))!.items[0].done).toBe(true));
  });

  it("카드를 누르면 메모가 열린다", async () => {
    fetchMock.mockResolvedValue(reply(done("1개예요", ["d1"])));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "마감{Enter}");
    await user.click(await screen.findByText("과제 제출"));
    expect(await screen.findByRole("complementary", { name: "할 일 메모" })).toBeInTheDocument();
  });

  it("지워진 항목의 id는 카드로 나오지 않는다", async () => {
    fetchMock.mockResolvedValue(reply(done("2개예요", ["d1", "ghost"])));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "마감{Enter}");
    const cards = await screen.findByRole("list", { name: "관련 할 일" });
    expect(within(cards).getAllByRole("article")).toHaveLength(1);
  });

  it("출처 칩은 결과 화면의 해당 하이라이트로 가는 링크", async () => {
    fetchMock.mockResolvedValue(reply(done("감점이에요", ["r1"], [{ notice_id: "n1", quote: "늦으면 감점입니다" }])));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "늦으면?{Enter}");
    const chips = await screen.findByRole("list", { name: "출처" });
    expect(within(chips).getByRole("link", { name: /근거 1/ })).toHaveAttribute("href", "/notice/n1?item=r1");
  });

  it("카드도 출처도 없는 답(찾지 못했어요)은 말풍선만", async () => {
    fetchMock.mockResolvedValue(reply(done("추가한 공지에서 찾지 못했어요")));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "다음 달 시험 언제야?{Enter}");
    await screen.findByText("추가한 공지에서 찾지 못했어요");
    expect(screen.queryByRole("list", { name: "관련 할 일" })).toBeNull();
    expect(screen.queryByRole("list", { name: "출처" })).toBeNull();
  });

  it("두 번째 질문에는 앞 대화가 history로 실린다", async () => {
    fetchMock.mockResolvedValueOnce(reply(done("첫 답"))).mockResolvedValueOnce(reply(done("둘째 답")));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "첫 질문{Enter}");
    await screen.findByText("첫 답");
    await user.type(box(), "둘째 질문{Enter}");
    await screen.findByText("둘째 답");
    expect(sent(1).history).toEqual([
      { role: "user", text: "첫 질문" },
      { role: "assistant", text: "첫 답" },
    ]);
  });
});

describe("입력", () => {
  it("Enter는 보내고 Shift+Enter는 줄바꿈이다", async () => {
    fetchMock.mockResolvedValue(reply(done("네")));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "첫 줄{Shift>}{Enter}{/Shift}둘째 줄");
    expect(box()).toHaveValue("첫 줄\n둘째 줄");
    expect(fetchMock).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    await screen.findByText("네");
    expect(sent().question).toBe("첫 줄\n둘째 줄");
    expect(box()).toHaveValue("");
  });

  it("빈 입력은 보낼 수 없고 200자를 넘겨 입력되지 않는다", async () => {
    const user = userEvent.setup();
    await renderWithNotice();
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();
    await user.click(box());
    await user.paste("가".repeat(250));
    expect((box() as HTMLTextAreaElement).value).toHaveLength(200);
  });

  it("답을 기다리는 동안은 또 보내지 못한다", async () => {
    let finish!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (finish = r)));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "질문{Enter}");
    expect(await screen.findByRole("status")).toHaveTextContent("공지에서 찾는 중이에요");
    await user.type(box(), "또 질문{Enter}");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    finish(reply(done("답")));
    await screen.findByText("답");
  });
});

describe("실패", () => {
  it("실패하면 서버 문구와 [다시 시도], 누르면 같은 질문을 다시 보낸다(질문은 한 번만 보인다)", async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ stage: "error", status: 502, code: "AI_FAILED", message: "AI가 잠시 응답하지 않아요. 다시 시도해 주세요" }))
      .mockResolvedValueOnce(reply(done("이번엔 됐어요")));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "마감 알려줘{Enter}");
    expect(await screen.findByText("AI가 잠시 응답하지 않아요. 다시 시도해 주세요")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    await screen.findByText("이번엔 됐어요");
    expect(screen.getAllByText("마감 알려줘")).toHaveLength(1);
    expect(sent(1).history).toEqual([]);
    expect(screen.queryByText("AI가 잠시 응답하지 않아요. 다시 시도해 주세요")).toBeNull();
  });

  it("하루 제한(429)은 문구만 보이고 다시 시도 버튼은 없다", async () => {
    fetchMock.mockResolvedValue(Response.json({ code: "RATE_LIMITED", message: "오늘은 질문을 다 썼어요. 내일 다시 물어봐 주세요", retryAfter: 100 }, { status: 429 }));
    const user = userEvent.setup();
    await renderWithNotice();
    await user.type(box(), "질문{Enter}");
    expect(await screen.findByText(/오늘은 질문을 다 썼어요/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
  });
});
