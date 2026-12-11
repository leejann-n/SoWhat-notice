import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoticeResult } from "@/components/notice/NoticeResult";
import type { Item, ItemType, Notice } from "@/lib/core/types";
import { getRepository } from "@/lib/store";
import { loadPrefs } from "@/lib/store/local";
import { HomeScreen } from "./HomeScreen";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const repository = getRepository();

function item(
  id: string,
  type: ItemType,
  opts: { date?: string; time?: string; done?: boolean; detail?: string } = {},
): Item {
  return {
    id,
    type,
    text: id,
    ...(opts.detail && { detail: opts.detail }),
    ...(opts.date && { due: { date: opts.date, ...(opts.time && { time: opts.time }), raw: "" } }),
    evidence: null,
    needsReview: false,
    reviewReasons: [],
    origin: "ai",
    done: opts.done ?? false,
    memo: { links: [], facts: [] },
  };
}

const notice = (id: string, title: string, items: Item[], createdAt = "2026-12-08T01:00:00.000Z"): Notice => ({
  id,
  title,
  rawText: "원문",
  noticeDate: "2026-12-09",
  items,
  createdAt,
  updatedAt: createdAt,
  source: "text",
});

const seed = async (...notices: Notice[]) => {
  for (const n of notices) await repository.save(n);
};
const cardOf = (text: string) => screen.getByText(text).closest("article") as HTMLElement;

beforeEach(async () => {
  // 시계는 2026-12-09(수) 13:00 서울로 고정한다. setTimeout은 그대로 둔다
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T13:00:00+09:00"));
  localStorage.clear();
  sessionStorage.clear();
  push.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("빈 상태 (FR-23)", () => {
  it("공지가 없으면 쭉이와 두 버튼만 보이고, 예시 체험은 예시 B가 채워진 /new로 간다", async () => {
    render(<HomeScreen />);
    expect(await screen.findByText("긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^내 공지\s*\d/ })).not.toBeInTheDocument(); // 목록 제목은 공지가 있을 때만

    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(
      screen.getByRole("button", { name: "예시 공지로 체험하기" }),
    );
    expect(push).toHaveBeenCalledWith("/new?example=b");
    await userEvent.click(screen.getByRole("button", { name: "＋ 내 공지 추가하기" }));
    expect(push).toHaveBeenCalledWith("/new");
  });
});

describe("개인정보처리방침 링크", () => {
  it("빈 상태에서도 홈 하단에 보인다 (구글 앱 심사는 빈 홈을 본다)", async () => {
    render(<HomeScreen />);
    await screen.findByText("긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요");
    const link = screen.getByRole("link", { name: "개인정보처리방침" });
    expect(link).toHaveAttribute("href", "/privacy");
    expect(link).not.toHaveAttribute("target");
    expect(screen.queryByRole("button", { name: /모든 데이터 지우기/ })).not.toBeInTheDocument();
  });

  it("공지가 있으면 [모든 데이터 지우기]와 함께 보인다", async () => {
    await seed(notice("n1", "특강 안내", [item("신청하기", "deadline", { date: "2026-12-10" })]));
    render(<HomeScreen />);
    await screen.findByText("신청하기");
    expect(screen.getByRole("link", { name: "개인정보처리방침" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("button", { name: /모든 데이터 지우기/ })).toBeInTheDocument();
  });
});

describe("첫 화면 뼈대: 서버 HTML에 제목이 이미 있다 (D58)", () => {
  const TITLE = "긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요";

  it("서버가 그린 HTML(자바스크립트 없이)에 빈 상태 제목이 h1로 들어 있고, 사용자 데이터는 쓰지 않는다", () => {
    const html = renderToString(<HomeScreen />);
    expect(html).toMatch(new RegExp(`<h1[^>]*>${TITLE}</h1>`));
    expect(html).toContain('data-home-shell="empty"');
    expect(html).toContain("data-loading"); // 불러오는 동안의 뼈대라는 표시
  });

  it("'데이터 있음' 뼈대도 같이 들어 있다: 고정 문구 h1 하나(진짜 인사는 데이터가 온 뒤에 바꾼다)", () => {
    const html = renderToString(<HomeScreen />);
    expect(html).toContain('data-home-shell="data"');
    expect(html).toContain("오늘 할 일을 확인하고 있어요");
    expect(html).toContain('aria-busy="true"');
  });

  it("공지가 없으면 뼈대가 그대로 진짜 빈 상태가 된다(같은 요소, loading 표시만 사라짐)", async () => {
    render(<HomeScreen />);
    const h1 = screen.getByRole("heading", { level: 1, name: TITLE });
    const shell = document.querySelector('[data-home-shell="empty"]')!;
    expect(shell).toHaveAttribute("data-loading");
    await waitFor(() => expect(shell).not.toHaveAttribute("data-loading"));
    expect(screen.getByRole("heading", { level: 1, name: TITLE })).toBe(h1); // 다시 그리지 않는다(LCP 재측정·깜빡임 방지)
    expect(document.querySelector('[data-home-shell="data"]')).toBeNull();
    expect(document.querySelectorAll("h1")).toHaveLength(1);
  });

  it("공지가 있으면 뼈대는 사라지고 진짜 인사만 남는다", async () => {
    await seed(notice("n1", "특강 안내", [item("신청하기", "deadline", { date: "2026-12-10" })]));
    render(<HomeScreen />);
    await screen.findByText("신청하기");
    expect(document.querySelector("[data-home-shell]")).toBeNull();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(document.querySelectorAll("h1")).toHaveLength(1);
  });

  it("불러온 뒤 다음 방문의 뼈대를 고르도록 힌트를 남긴다", async () => {
    render(<HomeScreen />);
    await waitFor(() => expect(localStorage.getItem("sowhat:home")).toBe("empty"));
  });

  it("공지가 있으면 힌트는 data", async () => {
    await seed(notice("n1", "특강 안내", [item("신청하기", "deadline", { date: "2026-12-10" })]));
    render(<HomeScreen />);
    await screen.findByText("신청하기");
    expect(localStorage.getItem("sowhat:home")).toBe("data");
  });
});

describe("서비스 소개 링크 (D56)", () => {
  it("개인정보처리방침 옆 바닥글에 있다(빈 상태·공지가 있을 때 모두)", async () => {
    render(<HomeScreen />);
    await screen.findByText("긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요");
    const about = screen.getByRole("link", { name: "서비스 소개" });
    expect(about).toHaveAttribute("href", "/welcome?tour=1");
    expect(about.closest("footer")).toBe(screen.getByRole("link", { name: "개인정보처리방침" }).closest("footer"));
  });
});

describe("인사와 요약 (7.1)", () => {
  it("오늘 남은 일이 있으면 개수를, 게스트는 이름 없이 알려 준다", async () => {
    await seed(
      notice("n1", "과제 공지", [
        item("과제 제출", "deadline", { date: "2026-12-09", time: "23:00" }),
        item("보고서", "deadline", { date: "2026-12-09", time: "18:00" }),
        item("내일 일", "deadline", { date: "2026-12-10" }),
      ]),
    );
    render(<HomeScreen />);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("오늘 끝낼 일이 2개 남았어요");
    const today = screen.getByRole("group", { name: "오늘 마감" });
    expect(today).toHaveTextContent("2");
    expect(today).toHaveTextContent("다음 마감 18:00");
    expect(screen.getByRole("group", { name: "완료율" })).toHaveTextContent("0 / 3");
  });

  it("오늘 마감이 없으면 여유롭다는 말과 다음 마감 날짜", async () => {
    await seed(notice("n1", "공지", [item("나중 일", "deadline", { date: "2026-12-18" })]));
    render(<HomeScreen />);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("오늘은 여유로운 날이에요");
    const tile = screen.getByRole("group", { name: "오늘 마감" });
    expect(tile).toHaveTextContent("오늘은 여유로워요");
    expect(tile).toHaveTextContent("다음 마감 12/18");
  });
});

describe("통합 목록 (FR-18~20)", () => {
  it("지난 마감이 맨 위에 '지남' 도장과 함께, 출처 공지 제목이 붙는다", async () => {
    await seed(
      notice("n1", "과제 공지", [
        item("내일 일", "deadline", { date: "2026-12-10", time: "09:00" }),
        item("지난 일", "deadline", { date: "2026-12-09", time: "12:30", detail: "게시판" }),
        item("금지 사항", "dont"),
      ]),
    );
    render(<HomeScreen />);
    await screen.findByText("지난 일");
    const list = screen.getAllByRole("article").map((a) => a.textContent);
    expect(list[0]).toContain("지난 일");
    expect(list[0]).toContain("지남");
    expect(list[0]).toContain("게시판 · 과제 공지");
    expect(list[1]).toContain("내일 일");
    expect(list[2]).toContain("금지 사항");
    // 유형 라벨이 보인다 (showTypeLabel 기본값)
    expect(within(cardOf("내일 일")).getByText("마감")).toBeInTheDocument();
  });

  it("홈에서 체크하면 저장소와 결과 화면에도 반영되고, 새로고침(다시 열기) 뒤에도 남는다", async () => {
    await seed(notice("n1", "과제 공지", [item("과제 제출", "deadline", { date: "2026-12-10" })]));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const home = render(<HomeScreen />);
    await user.click(await screen.findByRole("checkbox", { name: "과제 제출 완료" }));
    await waitFor(async () => expect((await repository.get("n1"))!.items[0].done).toBe(true));
    expect(screen.getByRole("group", { name: "완료율" })).toHaveTextContent("1 / 1");
    home.unmount();

    // 새로고침: 다시 그려도 체크가 남아 있다
    const again = render(<HomeScreen />);
    expect(await screen.findByRole("checkbox", { name: "과제 제출 완료" })).toBeChecked();
    again.unmount();

    // 결과 화면
    render(<NoticeResult id="n1" />);
    expect(await screen.findByRole("checkbox", { name: "과제 제출 완료" })).toBeChecked();
  });

  it("체크하면 완료 항목이 아래로 내려간다", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    await seed(
      notice("n1", "공지", [
        item("첫째", "deadline", { date: "2026-12-10" }),
        item("둘째", "deadline", { date: "2026-12-11" }),
      ]),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await user.click(await screen.findByRole("checkbox", { name: "첫째 완료" }));
    await waitFor(() => expect(screen.getAllByRole("article")[0]).toHaveTextContent("둘째"));
    vi.unstubAllGlobals();
  });

  it("보기와 필터는 sowhat:v1:prefs에 기억된다", async () => {
    await seed(notice("n1", "공지", [item("과제하기", "todo"), item("놓침", "risk")]));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await screen.findByText("과제하기");
    await user.click(screen.getByRole("button", { name: "놓치면" }));
    expect(screen.queryByText("과제하기")).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /달력/ }));
    expect(loadPrefs()).toEqual({ types: ["risk"], hideDone: false, view: "calendar" });
  });
});

describe("공지 삭제 (FR-22)", () => {
  it("삭제하면 통합 목록에서도 사라지고, 5초 안에 되돌리면 다시 나타난다", async () => {
    await seed(
      notice("n1", "과제 공지", [item("과제 제출", "deadline", { date: "2026-12-10" })]),
      notice("n2", "특강 공지", [item("특강 참석", "deadline", { date: "2026-12-11" })], "2026-12-08T02:00:00.000Z"),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    expect(await screen.findByRole("heading", { name: /내 공지\s*2/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "과제 공지 메뉴" }));
    await user.click(screen.getByRole("menuitem", { name: "삭제" }));
    expect(screen.getByText("이 공지와 할 일 1개를 삭제할까요?")).toBeInTheDocument();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "삭제" }));

    await waitFor(() => expect(screen.queryByText("과제 제출")).not.toBeInTheDocument());
    expect(screen.getByRole("heading", { name: /내 공지\s*1/ })).toBeInTheDocument();
    expect(await repository.get("n1")).toBeNull();

    await user.click(screen.getByRole("button", { name: "되돌리기" }));
    expect(await screen.findByText("과제 제출")).toBeInTheDocument();
    expect(await repository.get("n1")).not.toBeNull();
  });
});

describe("달력 보기 (FR-21)", () => {
  const seedCalendar = () =>
    seed(
      notice("n1", "공지", [
        item("마감 하나", "deadline", { date: "2026-12-09", time: "12:30" }),
        item("마감 둘", "deadline", { date: "2026-12-09", time: "23:00" }),
        item("마감 셋", "deadline", { date: "2026-12-10", time: "19:00" }),
        item("할 일", "todo", { date: "2026-12-09" }), // 막대는 마감 유형만
      ]),
    );

  it("12/9 칸에 막대 2개, 12/10 칸에 1개. 12/9를 누르면 2개 목록이 나온다", async () => {
    await seedCalendar();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await screen.findByText("마감 하나");
    await user.click(screen.getByRole("radio", { name: /달력/ }));

    const cell = (date: string) => document.querySelector(`[data-date="${date}"]`) as HTMLElement;
    expect(cell("2026-12-09").querySelectorAll("[data-bar]")).toHaveLength(2);
    expect(cell("2026-12-10").querySelectorAll("[data-bar]")).toHaveLength(1);
    expect(cell("2026-12-09")).toHaveAttribute("aria-label", expect.stringContaining("오늘"));

    await user.click(cell("2026-12-09"));
    const day = screen.getByRole("region", { name: "선택한 날의 마감" });
    expect(within(day).getByRole("heading")).toHaveTextContent("12월 9일 (수) · 오늘 마감 2");
    expect(within(day).getAllByRole("article")).toHaveLength(2);

    // 목록에서 바로 완료 체크 → 칸의 막대가 회색 취소선
    await user.click(within(day).getByRole("checkbox", { name: "마감 하나 완료" }));
    await waitFor(() => expect(cell("2026-12-09").querySelector("[data-bar][data-done]")).not.toBeNull());
  });

  it("지난 마감(미완료)은 막대에 '!' 표시와 data-overdue, 칸 낭독에 '지남'이 붙는다. 완료·미래는 아니다", async () => {
    await seed(
      notice("n1", "공지", [
        item("지난 미완료", "deadline", { date: "2026-12-08", time: "10:00" }),
        item("지난 완료", "deadline", { date: "2026-12-07", time: "10:00", done: true }),
        item("앞으로", "deadline", { date: "2026-12-10", time: "10:00" }),
      ]),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await user.click(await screen.findByRole("radio", { name: /달력/ }));
    const cell = (date: string) => document.querySelector(`[data-date="${date}"]`) as HTMLElement;
    const overdue = cell("2026-12-08").querySelector("[data-bar]") as HTMLElement;
    expect(overdue).toHaveAttribute("data-overdue", "true");
    expect(overdue).toHaveTextContent("!");
    expect(cell("2026-12-08")).toHaveAttribute("aria-label", expect.stringContaining("지남"));
    expect(cell("2026-12-07").querySelector("[data-bar]")).not.toHaveAttribute("data-overdue");
    expect(cell("2026-12-10").querySelector("[data-bar]")).not.toHaveAttribute("data-overdue");
    expect(cell("2026-12-10")).toHaveAttribute("aria-label", expect.not.stringContaining("지남"));
  });

  it("월요일 시작: 12/1(화) 앞 칸은 11/30(월)", async () => {
    await seedCalendar();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await user.click(await screen.findByRole("radio", { name: /달력/ }));
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["월", "화", "수", "목", "금", "토", "일"]);
    expect(document.querySelector('[data-date="2026-11-30"]')).not.toBeNull();
  });

  it("칸에는 최대 2개, 넘치면 +N", async () => {
    await seed(
      notice("n1", "공지", [
        item("가", "deadline", { date: "2026-12-09", time: "09:00" }),
        item("나", "deadline", { date: "2026-12-09", time: "10:00" }),
        item("다", "deadline", { date: "2026-12-09", time: "11:00" }),
        item("라", "deadline", { date: "2026-12-09", time: "12:00" }),
      ]),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await user.click(await screen.findByRole("radio", { name: /달력/ }));
    const cell = document.querySelector('[data-date="2026-12-09"]') as HTMLElement;
    expect(cell.querySelectorAll("[data-bar]")).toHaveLength(2);
    expect(cell).toHaveTextContent("+2");
  });
});

describe("할 일 메모 (D36)", () => {
  it("카드를 누르면 메모 패널이 열리고, [원문에서 보기]는 결과 화면의 그 항목으로 이동한다", async () => {
    await seed(
      notice("n1", "과제 공지", [
        {
          ...item("과제 제출", "deadline", { date: "2026-12-10" }),
          evidence: { quote: "원문", start: 0, end: 2 },
        },
      ]),
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await user.click(await screen.findByText("과제 제출"));
    const memo = screen.getByRole("complementary", { name: "할 일 메모" });
    await user.click(within(memo).getByRole("button", { name: "원문에서 보기" }));
    expect(push).toHaveBeenCalledWith("/notice/n1?item=%EA%B3%BC%EC%A0%9C%20%EC%A0%9C%EC%B6%9C");
  });

  it("내 메모는 0.5초 뒤 저장된다", async () => {
    await seed(notice("n1", "공지", [item("과제 제출", "deadline", { date: "2026-12-10" })]));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await user.click(await screen.findByText("과제 제출"));
    await user.type(screen.getByRole("textbox", { name: "내 메모" }), "도서관에서");
    await waitFor(async () => expect((await repository.get("n1"))!.items[0].memo.note).toBe("도서관에서"));
  });
});

describe("모든 데이터 지우기 (FR-28)", () => {
  it("'지우기'를 입력해야 실행된다", async () => {
    await seed(notice("n1", "공지", [item("할 일", "todo")]));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<HomeScreen />);
    await user.click(await screen.findByRole("button", { name: "모든 데이터 지우기" }));
    const dialog = screen.getByRole("dialog");
    const run = within(dialog).getByRole("button", { name: "지우기" });
    expect(run).toBeDisabled();
    await user.type(within(dialog).getByRole("textbox"), "지우기");
    expect(run).toBeEnabled();
    await user.click(run);
    await waitFor(async () => expect((await repository.list()).notices).toHaveLength(0));
  });
});
