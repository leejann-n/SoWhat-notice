import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeResult } from "@/lib/ai/protocol";
import { takeFlash } from "@/lib/client/flash";
import { savePending } from "@/lib/client/pending";
import type { Item, Notice } from "@/lib/core/types";
import { getRepository } from "@/lib/store";
import { NoticeResult } from "./NoticeResult";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const RAW = "금요일까지 과제를 내세요. 늦으면 감점입니다. 특강은 구글폼으로 신청하세요.";
const at = (quote: string) => ({ quote, start: RAW.indexOf(quote), end: RAW.indexOf(quote) + quote.length });

const base = {
  needsReview: false,
  reviewReasons: [],
  origin: "ai" as const,
  done: false,
  memo: { links: [], facts: [] },
};
const items: Item[] = [
  {
    ...base,
    id: "d1",
    type: "deadline",
    text: "과제 제출",
    due: { date: "2026-12-11", time: "23:59", raw: "금요일" },
    evidence: at("금요일까지 과제를 내세요"),
  },
  { ...base, id: "r1", type: "risk", text: "늦으면 감점", evidence: at("늦으면 감점입니다") },
  {
    ...base,
    id: "t1",
    type: "todo",
    text: "특강 신청",
    needsReview: true,
    reviewReasons: ["low_confidence", "evidence_not_found"],
    evidence: null,
    memo: {
      links: [
        { url: "https://forms.gle/sowhat-demo", label: "특강 신청 구글폼" },
        { url: "javascript:alert(1)", label: "나쁜 링크" },
      ],
      facts: [{ label: "장소", value: "3층 세미나실" }],
    },
  },
];
const result: AnalyzeResult = { rawText: RAW, title: "과제 공지", items, isNotice: true };

const repository = getRepository();
const stored = (id: string) => repository.get(id) as Promise<Notice>;

function seedPending(): string {
  return savePending({ result, noticeDate: "2026-12-09", source: "text" });
}
async function seedStored(): Promise<string> {
  const id = "stored0001";
  await repository.save({
    id,
    title: "과제 공지",
    rawText: RAW,
    noticeDate: "2026-12-09",
    items,
    createdAt: "2026-12-09T01:00:00.000Z",
    updatedAt: "2026-12-09T01:00:00.000Z",
    source: "text",
  });
  return id;
}

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockClear();
  Element.prototype.scrollIntoView = vi.fn();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("결과 화면: 그룹과 카드", () => {
  it("마감 → 할 일 → 놓치면 순서로 그룹 제목에 개수를 보여 주고 빈 그룹(금지)은 숨긴다", async () => {
    render(<NoticeResult id={seedPending()} />);
    const headings = await screen.findAllByRole("heading", { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual(["원문 · 12/9(수) 기준", "마감1", "할 일1", "놓치면1"]);
    expect(screen.getByText("원문 · 12/9(수) 기준")).toBeInTheDocument();
  });

  it("근거 없는 AI 카드는 '근거를 찾지 못했어요'를 보여 준다", async () => {
    render(<NoticeResult id={seedPending()} />);
    const card = (await screen.findByText("특강 신청")).closest("article")!;
    expect(within(card).getByText("근거를 찾지 못했어요")).toBeInTheDocument();
  });

  it("'확인 필요' 라벨을 누르면 한국어 이유가 보이고 [맞아요]로 풀린다", async () => {
    const user = userEvent.setup();
    render(<NoticeResult id={seedPending()} />);
    const card = (await screen.findByText("특강 신청")).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "확인 필요" }));
    expect(within(card).getByText("쭉이도 확실하지 않아요. 한 번 확인해 주세요")).toBeInTheDocument();
    expect(within(card).getByText("원문에서 근거를 찾지 못했어요")).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "할 일 메모" })).toBeNull(); // 카드 클릭이 아니다
    await user.click(within(card).getByRole("button", { name: "맞아요" }));
    expect(screen.queryByRole("button", { name: /^확인 필요/ })).toBeNull();
  });
});

describe("결과 화면: 메모 (FR-35)", () => {
  it("카드를 누르면 메모가 열린다: 링크는 안전한 것만, 정보는 이름:값", async () => {
    const user = userEvent.setup();
    render(<NoticeResult id={seedPending()} />);
    await user.click(await screen.findByText("특강 신청"));
    const memo = screen.getByRole("complementary", { name: "할 일 메모" });
    const open = within(memo).getByRole("link", { name: /열기/ });
    expect(open).toHaveAttribute("href", "https://forms.gle/sowhat-demo");
    expect(open).toHaveAttribute("target", "_blank");
    expect(open).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(within(memo).getAllByRole("link")).toHaveLength(1); // javascript: 주소는 숨김
    expect(within(memo).getByText("장소")).toBeInTheDocument();
    expect(within(memo).getByText("3층 세미나실")).toBeInTheDocument();
  });

  it("링크·정보가 없으면 그 칸을 숨기고 근거 없음 안내를 보여 준다", async () => {
    const user = userEvent.setup();
    render(<NoticeResult id={seedPending()} />);
    await user.click(await screen.findByText("늦으면 감점"));
    const memo = screen.getByRole("complementary", { name: "할 일 메모" });
    expect(within(memo).queryByText("링크")).toBeNull();
    expect(within(memo).queryByText("핵심 정보")).toBeNull();
    expect(within(memo).getByText("원문 근거")).toBeInTheDocument();
    expect(within(memo).getByRole("button", { name: "원문에서 보기" })).toBeInTheDocument();
  });

  it("다른 카드를 누르면 내용이 바뀌고, 체크박스·✎·✕는 메모를 열지 않는다", async () => {
    const user = userEvent.setup();
    render(<NoticeResult id={seedPending()} />);
    await user.click(await screen.findByRole("checkbox", { name: "과제 제출 완료" }));
    await user.click(screen.getByRole("button", { name: "과제 제출 수정" }));
    expect(screen.queryByRole("complementary", { name: "할 일 메모" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "취소" }));
    await user.click(screen.getByText("과제 제출"));
    expect(within(screen.getByRole("complementary")).getByText("과제 제출")).toBeInTheDocument();
    await user.click(screen.getByText("늦으면 감점"));
    expect(within(screen.getByRole("complementary")).getByText("늦으면 감점")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("카드를 누르면 원문 근거 위치로 스크롤하고, 하이라이트를 누르면 카드로 스크롤한다", async () => {
    const user = userEvent.setup();
    render(<NoticeResult id={seedPending()} />);
    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    await user.click(await screen.findByText("늦으면 감점"));
    await waitFor(() => expect(scroll).toHaveBeenCalled());
    const mark = screen.getByRole("button", { name: "늦으면 감점입니다" });
    expect(mark).toHaveAttribute("data-flash", "true");

    scroll.mockClear();
    await user.click(screen.getByRole("button", { name: "금요일까지 과제를 내세요" }));
    await waitFor(() => expect(scroll).toHaveBeenCalled());
    expect(document.getElementById("card-d1")).toHaveAttribute("data-flash", "true");
    expect(screen.queryByRole("complementary", { name: "할 일 메모" })).not.toBeNull(); // 열려 있던 메모는 그대로
  });
});

describe("결과 화면: 편집 (FR-16)", () => {
  it("저장된 공지에서 수정·삭제·되돌리기·추가가 0.5초 뒤 저장 데이터에 반영되고 새로고침 뒤에도 유지된다", async () => {
    const user = userEvent.setup();
    const id = await seedStored();
    const first = render(<NoticeResult id={id} />);

    // 수정: 확인 필요도 풀린다
    await user.click(await screen.findByRole("button", { name: "특강 신청 수정" }));
    const text = screen.getByRole("textbox", { name: "문장" });
    await user.clear(text);
    await user.type(text, "특강 신청하기");
    await user.click(screen.getByRole("button", { name: "확인" }));
    expect(screen.getByText("특강 신청하기")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^확인 필요/ })).toBeNull();
    await waitFor(
      async () =>
        expect((await stored(id)).items.find((i) => i.id === "t1")).toMatchObject({
          text: "특강 신청하기",
          needsReview: false,
        }),
      { timeout: 3000 },
    );

    // 삭제 → 되돌리기
    await user.click(screen.getByRole("button", { name: "늦으면 감점 삭제" }));
    expect(screen.queryByText("늦으면 감점")).toBeNull();
    await waitFor(async () => expect((await stored(id)).items.map((i) => i.id)).toEqual(["d1", "t1"]), {
      timeout: 3000,
    });
    await user.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(screen.getByText("늦으면 감점")).toBeInTheDocument();
    await waitFor(async () => expect((await stored(id)).items.map((i) => i.id)).toEqual(["d1", "r1", "t1"]), {
      timeout: 3000,
    });

    // 직접 추가
    await user.click(screen.getByRole("button", { name: /항목 직접 추가/ }));
    await user.click(screen.getByRole("radio", { name: "금지" }));
    await user.type(screen.getByRole("textbox", { name: "문장" }), "녹음 금지");
    await user.click(screen.getByRole("button", { name: "추가" }));
    const card = screen.getByText("녹음 금지").closest("article")!;
    expect(within(card).getByText("직접 추가")).toBeInTheDocument();
    await waitFor(
      async () =>
        expect((await stored(id)).items.at(-1)).toMatchObject({
          text: "녹음 금지",
          type: "dont",
          origin: "user",
          evidence: null,
        }),
      { timeout: 3000 },
    );

    // 새로고침 = 다시 그리기
    first.unmount();
    render(<NoticeResult id={id} />);
    expect(await screen.findByText("특강 신청하기")).toBeInTheDocument();
    expect(screen.getByText("녹음 금지")).toBeInTheDocument();
    expect(screen.getByText("늦으면 감점")).toBeInTheDocument();
  });

  it("문장을 비우면 확인 버튼이 꺼지고, 마감은 일시가 없으면 안내한다", async () => {
    const user = userEvent.setup();
    render(<NoticeResult id={seedPending()} />);
    await user.click(await screen.findByRole("button", { name: /항목 직접 추가/ }));
    expect(screen.getByRole("button", { name: "추가" })).toBeDisabled();
    await user.type(screen.getByRole("textbox", { name: "문장" }), "제출");
    expect(screen.getByRole("button", { name: "추가" })).toBeEnabled();
    await user.click(screen.getByRole("radio", { name: "마감" }));
    expect(screen.getByText("마감 일시를 넣어 주세요")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "추가" })).toBeDisabled();
  });
});

describe("결과 화면: 저장 (FR-17)", () => {
  it("저장 전 편집과 내 메모가 [저장] 때 함께 저장되고, 홈으로 가며 토스트를 남긴다", async () => {
    const user = userEvent.setup();
    const id = seedPending();
    render(<NoticeResult id={id} />);
    await user.click(await screen.findByRole("button", { name: "제목 수정" }));
    const title = screen.getByRole("textbox", { name: "제목" });
    await user.clear(title);
    await user.type(title, "새 제목");
    await user.keyboard("{Enter}");

    await user.click(screen.getByRole("button", { name: "과제 제출 수정" }));
    const text = screen.getByRole("textbox", { name: "문장" });
    await user.clear(text);
    await user.type(text, "과제 꼭 제출");
    await user.click(screen.getByRole("button", { name: "확인" }));

    await user.click(screen.getByText("과제 꼭 제출"));
    await user.type(screen.getByRole("textbox", { name: "내 메모" }), "교수님께 메일");

    expect(await repository.get(id)).toBeNull(); // 아직 저장 전
    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    const saved = await stored(id);
    expect(saved.title).toBe("새 제목");
    expect(saved.items.find((i) => i.id === "d1")).toMatchObject({
      text: "과제 꼭 제출",
      memo: { note: "교수님께 메일" },
    });
    expect(takeFlash()).toBe("저장했어요");
  });

  it("제목이 비어 있으면 '제목 없는 공지'로 저장한다", async () => {
    const user = userEvent.setup();
    const id = seedPending();
    render(<NoticeResult id={id} />);
    await user.click(await screen.findByRole("button", { name: "제목 수정" }));
    await user.clear(screen.getByRole("textbox", { name: "제목" }));
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect((await stored(id)).title).toBe("제목 없는 공지");
  });

  it("저장 전에 [← 홈]을 누르면 확인하고, 취소하면 머무른다", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<NoticeResult id={seedPending()} />);
    const home = await screen.findByRole("link", { name: /홈/ });
    // React 핸들러(루트)가 지난 뒤 document에서 기본 동작이 막혔는지 본다
    const click = vi.fn((e: MouseEvent) => e.defaultPrevented);
    document.addEventListener("click", click);
    await user.click(home);
    document.removeEventListener("click", click);
    expect(confirm).toHaveBeenCalledWith("저장하지 않고 나갈까요?");
    expect(click).toHaveReturnedWith(true);
  });

  it("저장된 공지를 다시 열어 고치면 자동 저장되고 나가기 확인은 없다", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm");
    const id = await seedStored();
    render(<NoticeResult id={id} />);
    await user.click(await screen.findByRole("link", { name: /홈/ }));
    expect(confirm).not.toHaveBeenCalled();
  });

  it("없는 공지는 안내를 보여 준다", async () => {
    render(<NoticeResult id="nothing000" />);
    expect(await screen.findByRole("heading", { level: 1, name: "공지를 찾지 못했어요" })).toBeInTheDocument();
  });

  it("저장 실패(용량 초과)는 안내 줄로 보여 주고 머무른다", async () => {
    const user = userEvent.setup();
    render(<NoticeResult id={seedPending()} />);
    const quota = new DOMException("full", "QuotaExceededError");
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw quota;
    });
    await user.click(await screen.findByRole("button", { name: "저장" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("저장 공간이 부족해요");
    expect(push).not.toHaveBeenCalled();
    setItem.mockRestore();
    await act(async () => {});
  });
});

describe("결과 화면: 홈에서 오는 길 (FR-21 · FR-23)", () => {
  afterEach(() => window.history.replaceState({}, "", "/"));

  it("?item=을 달고 오면 그 항목의 근거 하이라이트로 스크롤한다", async () => {
    const id = await seedStored();
    window.history.replaceState({}, "", `/notice/${id}?item=d1`);
    render(<NoticeResult id={id} />);
    await screen.findByText("과제 제출");
    await waitFor(() => {
      const scrolled = vi.mocked(Element.prototype.scrollIntoView).mock.contexts as HTMLElement[];
      expect(scrolled.some((el) => el.getAttribute("data-evidence")?.split(" ").includes("d1"))).toBe(true);
    });
  });

  it("미리 저장한 예시 결과는 '예시 결과예요'를 보여 주고, 저장한 공지에는 보이지 않는다", async () => {
    const pendingId = savePending({ result, noticeDate: "2026-12-09", source: "text", example: true });
    const first = render(<NoticeResult id={pendingId} />);
    expect(await screen.findByRole("status")).toHaveTextContent("예시 결과예요");
    first.unmount();

    render(<NoticeResult id={await seedStored()} />);
    await screen.findByText("과제 제출");
    expect(screen.queryByText(/예시 결과예요/)).toBeNull();
  });
});

describe("결과 화면: 캘린더 메뉴 (FR-29)", () => {
  it("헤더 [캘린더] 메뉴에서 구글 링크는 제목·시간이 채워진 주소, .ics는 파일로 내려받는다", async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => "blob:ics");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<NoticeResult id={await seedStored()} />);
    await screen.findByText("과제 제출");
    const trigger = screen.getByRole("button", { name: "캘린더" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);

    const google = screen.getByRole("link", { name: "구글 캘린더" });
    const url = new URL(google.getAttribute("href")!);
    expect(url.searchParams.get("text")).toBe("[마감] 과제 제출");
    expect(url.searchParams.get("dates")).toBe("20261211T232900/20261211T235900");
    expect(url.searchParams.get("ctz")).toBe("Asia/Seoul");
    expect(google).toHaveAttribute("target", "_blank");

    await user.click(screen.getByRole("button", { name: /애플·삼성 캘린더/ }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(await blob.text()).toContain("SUMMARY:[마감] 과제 제출");
    expect(clicked).toHaveBeenCalled();
    expect(screen.queryByRole("group", { name: "캘린더에 추가" })).toBeNull(); // 누르면 닫힌다
    clicked.mockRestore();
  });

  it("Esc로 닫고 트리거로 포커스가 돌아온다", async () => {
    const user = userEvent.setup();
    render(<NoticeResult id={await seedStored()} />);
    await screen.findByText("과제 제출");
    const trigger = screen.getByRole("button", { name: "캘린더" });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "캘린더에 추가" })).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("마감이 없는 공지는 캘린더 버튼이 꺼져 있다", async () => {
    const id = "nodue000001";
    await repository.save({
      id,
      title: "마감 없음",
      rawText: RAW,
      noticeDate: "2026-12-09",
      items: [items[1]],
      createdAt: "2026-12-09T01:00:00.000Z",
      updatedAt: "2026-12-09T01:00:00.000Z",
      source: "text",
    });
    render(<NoticeResult id={id} />);
    await screen.findByText("늦으면 감점");
    expect(screen.getByRole("button", { name: "캘린더" })).toBeDisabled();
  });
});
