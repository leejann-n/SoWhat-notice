// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHAT_ERRORS, type ChatEvent } from "@/lib/chat/protocol";
import { CHECK_CARDS_TEXT, NOT_FOUND_HINT, NOT_FOUND_TEXT, OFF_TOPIC_TEXT, type ItemLite } from "@/lib/core/chat";
import { POST } from "./route";

const create = vi.hoisted(() => vi.fn());
const member = vi.hoisted(() => ({ userId: null as string | null, db: null as unknown }));
vi.mock("@/lib/supabase/server", () => ({
  getServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: member.userId ? { id: member.userId } : null } }) },
  }),
}));
vi.mock("@/lib/store/supabaseDb", () => ({ createSupabaseDb: () => member.db }));
vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const { default: Real } = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  class Mock {
    static APIConnectionTimeoutError = Real.APIConnectionTimeoutError;
    static APIError = Real.APIError;
    messages = { create };
  }
  return { default: Mock };
});

const RAW = "금요일 12월 11일까지 과제를 내세요. 특강은 3층 세미나실에서 합니다. 늦으면 감점입니다.";
const lite = (partial: Partial<ItemLite> & Pick<ItemLite, "id" | "text">): ItemLite => ({
  noticeId: "n1",
  noticeTitle: "과제 공지",
  type: "deadline",
  done: false,
  facts: [],
  ...partial,
});
const ITEMS: ItemLite[] = [
  lite({ id: "d1", text: "과제 제출", due: { date: "2026-12-11", time: "23:59" } }),
  lite({ id: "d2", text: "특강 신청", due: { date: "2026-12-09", time: "23:00" } }),
  lite({ id: "r1", text: "늦으면 감점", type: "risk" }),
];

let id = 0;
const toolUse = (name: string, input: unknown) => ({ type: "tool_use", id: `t${++id}`, name, input });
const turn = (...blocks: unknown[]) => ({ stop_reason: "tool_use", content: blocks });
const answer = (text: string, item_ids: string[] = [], citations: { notice_id: string; quote: string }[] = []) =>
  turn(toolUse("answer", { text, item_ids, citations }));
const search = (input: unknown = {}) => turn(toolUse("search_items", input));

let ip = 0;
function request(body: Record<string, unknown> = {}, from = `10.0.0.${++ip}`) {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "x-forwarded-for": from, "content-type": "application/json" },
    body: JSON.stringify({ question: "이번 주 마감 알려줘", items: ITEMS, notices: [{ id: "n1", rawText: RAW }], ...body }),
  });
}
async function events(response: Response): Promise<ChatEvent[]> {
  return (await response.text()).trim().split("\n").map((l) => JSON.parse(l) as ChatEvent);
}
const done = (all: ChatEvent[]) => (all.at(-1) as Extract<ChatEvent, { stage: "done" }>).result;
const ask = async (body?: Parameters<typeof request>[0]) => events(await POST(request(body)));

let logs: string[] = [];
beforeEach(() => {
  create.mockReset();
  vi.stubEnv("ANTHROPIC_MODEL", "claude-sonnet-5-5");
  vi.stubEnv("ANTHROPIC_FALLBACK_MODEL", "claude-haiku-5-5");
  logs = [];
  member.userId = null;
  vi.spyOn(console, "info").mockImplementation((line: string) => void logs.push(line));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("정상 답변", () => {
  it("검색 → 답: 단계 이벤트 뒤 done, 카드는 일시순(AI가 낸 순서가 아니라)", async () => {
    create.mockResolvedValueOnce(search({ from: "2026-12-07", to: "2026-12-13" }));
    create.mockResolvedValueOnce(answer("이번 주 마감은 2개예요", ["d1", "d2"]));
    const all = await ask();
    expect(all.map((e) => e.stage)).toEqual(["search", "answer", "done"]);
    expect(done(all)).toEqual({ text: "이번 주 마감은 2개예요", item_ids: ["d2", "d1"], citations: [] });
  });

  it("search_items는 서버가 요청의 항목으로 실행해 결과를 AI에게 돌려준다", async () => {
    create.mockResolvedValueOnce(search({ from: "2026-12-07", to: "2026-12-10" }));
    create.mockResolvedValueOnce(answer("특강 신청이에요", ["d2"]));
    await ask();
    const second = create.mock.calls[1][0];
    const result = second.messages.at(-1).content[0];
    expect(result.type).toBe("tool_result");
    const payload = JSON.parse(result.content) as { count: number; items: ItemLite[] };
    expect(payload.items.map((i) => i.id)).toEqual(["d2"]);
  });

  it("시스템 프롬프트에 오늘 날짜·요일·시간대와 이번 주 범위가 있다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T04:00:00Z"));
    create.mockResolvedValueOnce(answer("없어요"));
    await ask();
    vi.useRealTimers();
    const { system } = create.mock.calls[0][0];
    expect(system).toContain("2026-12-09(수)");
    expect(system).toContain("Asia/Seoul");
    expect(system).toContain("2026-12-07 ~ 2026-12-13");
    expect(system).toContain(NOT_FOUND_TEXT);
  });

  it("대화 기록(history)을 앞에 붙인다", async () => {
    create.mockResolvedValueOnce(answer("네"));
    await ask({ history: [{ role: "user", text: "특강 언제야?" }, { role: "assistant", text: "12/9예요" }], question: "장소는?" });
    const { messages } = create.mock.calls[0][0];
    expect(messages.map((m: { role: string }) => m.role)).toEqual(["user", "assistant", "user"]);
  });
});

describe("검증 (FR-37)", () => {
  it("없는 item_id와 원문에 없는 인용은 결과에 나오지 않는다", async () => {
    create.mockResolvedValueOnce(turn(toolUse("get_notice", { id: "n1" })));
    create.mockResolvedValueOnce(
      answer("특강은 3층이에요", ["d2", "ghost-1"], [
        { notice_id: "n1", quote: "특강은 3층 세미나실에서 합니다" },
        { notice_id: "n1", quote: "특강은 지하 1층에서 합니다" },
        { notice_id: "n9", quote: "특강은 3층 세미나실에서 합니다" },
      ]),
    );
    const result = done(await ask());
    expect(result.item_ids).toEqual(["d2"]);
    expect(result.citations).toEqual([{ notice_id: "n1", quote: "특강은 3층 세미나실에서 합니다" }]);
  });

  it("get_notice로 읽지 않은 공지의 인용은 버린다", async () => {
    create.mockResolvedValueOnce(answer("과제예요", ["d1"], [{ notice_id: "n1", quote: "과제를 내세요" }]));
    expect(done(await ask()).citations).toEqual([]);
  });

  it("요청에 원문이 없는 공지는 get_notice가 실패로 돌아간다(지어내지 않게)", async () => {
    create.mockResolvedValueOnce(turn(toolUse("get_notice", { id: "n2" })));
    create.mockResolvedValueOnce(answer("항목만 알아요", []));
    await ask();
    const result = create.mock.calls[1][0].messages.at(-1).content[0];
    expect(result.is_error).toBe(true);
  });

  it("문장 날짜가 카드와 다르면 1회 다시 만들고, 맞으면 그 답을 쓴다", async () => {
    create.mockResolvedValueOnce(answer("12월 12일까지예요", ["d1"]));
    create.mockResolvedValueOnce(answer("12월 11일까지예요", ["d1"]));
    const result = done(await ask());
    expect(result.text).toBe("12월 11일까지예요");
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0].messages.at(-1).content).toContain("12/12");
    expect(JSON.parse(logs[0])).toMatchObject({ ok: true, regenerated: true });
  });

  it("다시 만들어도 다르면 문장을 '아래 카드를 확인해 주세요'로 바꾸고 카드는 남긴다", async () => {
    create.mockResolvedValue(answer("12월 12일까지예요", ["d1"]));
    const result = done(await ask());
    expect(result).toEqual({ text: CHECK_CARDS_TEXT, item_ids: ["d1"], citations: [] });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("다시 만들다 실패하면 처음 답의 카드를 살리고 문장만 바꾼다", async () => {
    create.mockResolvedValueOnce(answer("12월 12일까지예요", ["d1"]));
    create.mockRejectedValue(new Error("boom"));
    expect(done(await ask()).text).toBe(CHECK_CARDS_TEXT);
  });
});

describe("거절과 찾지 못함", () => {
  it("공지와 무관한 질문은 거절 문구, 카드 없음", async () => {
    create.mockResolvedValueOnce(answer(OFF_TOPIC_TEXT));
    const result = done(await ask({ question: "오늘 날씨 어때?" }));
    expect(result).toEqual({ text: OFF_TOPIC_TEXT, item_ids: [], citations: [] });
    expect(create).toHaveBeenCalledTimes(1); // 도구 없이 바로 답
  });

  it("찾지 못했으면 카드 없이 그 문구", async () => {
    create.mockResolvedValueOnce(search({ keyword: "시험" }));
    create.mockResolvedValueOnce(answer(NOT_FOUND_TEXT));
    expect(done(await ask({ question: "다음 달 시험 언제야?" }))).toEqual({ text: NOT_FOUND_TEXT, item_ids: [], citations: [] });
  });
});

describe("도구 호출 한도", () => {
  it("3회를 넘는 호출은 실행하지 않고, 한도에 닿으면 answer 도구만 준다", async () => {
    create
      .mockResolvedValueOnce(search())
      .mockResolvedValueOnce(search())
      .mockResolvedValueOnce(turn(toolUse("search_items", {}), toolUse("search_items", {}))) // 3번째 + 한도 초과 1
      .mockResolvedValueOnce(answer("여기까지예요", ["d1"]));
    await ask();
    expect(create).toHaveBeenCalledTimes(4);
    const last = create.mock.calls[3][0];
    expect(last.tools.map((t: { name: string }) => t.name)).toEqual(["answer"]);
    const results = last.messages.at(-1).content;
    expect(results[0].is_error).toBeUndefined();
    expect(results[1].is_error).toBe(true);
    expect(create.mock.calls[0][0].tools.map((t: { name: string }) => t.name)).toEqual(["search_items", "get_notice", "answer"]);
  });
});

describe("실패 처리 (D27)", () => {
  const failed = { stage: "error", status: 502, code: "AI_FAILED", message: CHAT_ERRORS.AI_FAILED.message };

  it("기본 모델이 실패하면 대체 모델로 한 번 더", async () => {
    create.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(answer("네", ["d1"]));
    expect(done(await ask()).item_ids).toEqual(["d1"]);
    expect(create.mock.calls.map((c) => c[0].model)).toEqual(["claude-sonnet-5-5", "claude-haiku-5-5"]);
  });

  it("글로만 답하면 answer 도구로 답해 달라고 이어 부탁한다", async () => {
    create.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "네" }] });
    create.mockResolvedValueOnce(answer("과제예요", ["d1"]));
    expect(done(await ask()).text).toBe("과제예요");
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0].model).toBe("claude-sonnet-5-5");
  });

  it("모두 실패하면 502 줄", async () => {
    create.mockRejectedValue(new Error("boom"));
    expect((await ask()).at(-1)).toEqual(failed);
    expect(create).toHaveBeenCalledTimes(2);
    expect(JSON.parse(logs[0])).toMatchObject({ ok: false, code: "AI_FAILED" });
  });

  it("로그에 질문·답·항목 내용이 없다 (대화를 저장하지 않는다)", async () => {
    create.mockResolvedValueOnce(answer("비밀 답변", ["d1"]));
    await ask({ question: "비밀 질문입니다" });
    expect(logs.join("")).not.toMatch(/비밀|과제 제출/);
  });
});

describe("요청 검사", () => {
  it("질문이 없거나 200자를 넘으면 400", async () => {
    for (const question of ["", "   ", "가".repeat(201)]) {
      const response = await POST(request({ question }));
      expect(response.status).toBe(400);
      expect((await response.json()).code).toBe("INVALID_INPUT");
    }
  });
  it("JSON이 아니거나 항목 모양이 틀리면 400", async () => {
    const bad = new Request("http://localhost/api/chat", { method: "POST", body: "{", headers: { "x-forwarded-for": "9.9.9.9" } });
    expect((await POST(bad)).status).toBe(400);
    expect((await POST(request({ items: [{ id: 1 }] }))).status).toBe(400);
  });
  it("원문 글자 수 합이 상한을 넘으면 413", async () => {
    const response = await POST(request({ notices: [{ id: "a", rawText: "가".repeat(30_000) }, { id: "b", rawText: "나" }] }));
    expect(response.status).toBe(413);
  });
  it("본문이 너무 크면 413 (읽기 전에 content-length로)", async () => {
    const req = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "x-forwarded-for": "8.8.8.8", "content-length": String(5 * 1024 * 1024) },
      body: "{}",
    });
    const response = await POST(req);
    expect(response.status).toBe(413);
    expect(create).not.toHaveBeenCalled();
  });
  it("history는 10턴(20개)까지", async () => {
    const history = Array.from({ length: 21 }, (_, i) => ({ role: i % 2 ? ("assistant" as const) : ("user" as const), text: "말" }));
    expect((await POST(request({ history }))).status).toBe(400);
  });
});

describe("호출 제한 (하루 30회)", () => {
  it("같은 IP의 31번째 요청은 429와 남은 초", async () => {
    create.mockResolvedValue(answer("네"));
    for (let i = 0; i < 30; i++) {
      expect((await POST(request({}, "7.7.7.7"))).status).toBe(200);
    }
    const response = await POST(request({}, "7.7.7.7"));
    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.code).toBe("RATE_LIMITED");
    expect(body.retryAfter).toBeGreaterThan(0);
    expect(response.headers.get("retry-after")).toBe(String(body.retryAfter));
  });
});

describe("'참고' 카드 검사 (D40)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T04:00:00Z")); // 서울 12/9 13:00 → 가장 가까운 미완료 마감은 d2(12/9 23:00)
  });
  afterEach(() => vi.useRealTimers());

  const withReference = (text: string, item_ids: string[], query_kind: string, reference_id: string) =>
    turn(toolUse("answer", { text, item_ids, citations: [], query_kind, reference_id }));
  const TEXT = "이번 주 항목은 없어요. 참고로 가장 가까운 마감이에요.";

  it("기간 질문의 가장 가까운 마감은 '참고'로 붙는다", async () => {
    create.mockResolvedValueOnce(withReference(TEXT, ["d2"], "period", "d2"));
    expect(done(await ask({ question: "다음 달 뭐 있어?" }))).toEqual({ text: TEXT, item_ids: ["d2"], citations: [] });
  });
  it("가장 가까운 마감이 아니면 카드와 '참고' 문장을 뺀다", async () => {
    create.mockResolvedValueOnce(withReference(TEXT, ["d1"], "period", "d1"));
    expect(done(await ask({ question: "다음 달 뭐 있어?" }))).toEqual({ text: `${NOT_FOUND_TEXT}. ${NOT_FOUND_HINT}`, item_ids: [], citations: [] }); // D55: 카드가 0개가 되면 문장도 거절 문구로
  });
  it("주제 질문에는 참고 카드를 붙이지 않는다", async () => {
    create.mockResolvedValueOnce(withReference("시험은 없어요. 참고로 가장 가까운 마감이에요.", ["d2"], "topic", "d2"));
    expect(done(await ask({ question: "시험 언제야?" }))).toEqual({ text: `${NOT_FOUND_TEXT}. ${NOT_FOUND_HINT}`, item_ids: [], citations: [] }); // D55
  });
});

describe("회원 경로 (STEP 10)", () => {
  async function memberDb() {
    const { createFakeDb } = await import("@/lib/store/fakeDb");
    const { makeNotice } = await import("@/lib/store/fixtures");
    const db = createFakeDb();
    await db.putNotice(makeNotice("m1", { title: "내 공지", rawText: "회원 공지 원문입니다" }));
    return db;
  }

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  });

  it("로그인했으면 요청에 실린 항목이 아니라 DB의 항목을 읽는다", async () => {
    member.userId = "u1";
    member.db = await memberDb();
    create.mockResolvedValueOnce(search({}));
    create.mockResolvedValueOnce(answer("과제 제출이 있어요", ["m1-1"]));

    const all = await ask(); // 본문에는 d1·d2·r1(게스트용 ITEMS)이 실려 있다

    const result = done(all);
    expect(result.item_ids).toEqual(["m1-1"]); // DB의 항목 id만 카드가 된다
    const searchResult = JSON.stringify(create.mock.calls[1][0].messages);
    expect(searchResult).toContain("m1-1");
    expect(searchResult).not.toContain("d1");
  });

  it("로그인 설정이 있어도 세션이 없으면 게스트 경로(요청의 항목)를 쓴다", async () => {
    create.mockResolvedValueOnce(search({}));
    create.mockResolvedValueOnce(answer("마감이 있어요", ["d1"]));
    expect(done(await ask()).item_ids).toEqual(["d1"]);
  });

  it("횟수 제한은 IP가 아니라 계정 기준이다", async () => {
    member.userId = "u-limit";
    member.db = await memberDb();
    create.mockResolvedValue(answer(NOT_FOUND_TEXT));
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await POST(request({}, `10.9.9.${i}`))).status); // IP는 매번 다르다
    expect(statuses.at(-1)).toBe(CHAT_ERRORS.RATE_LIMITED.status);
    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
  });
});

describe("근거 없는 답은 코드가 거절 문구로 바꾼다 (D55)", () => {
  const REPLACED = "[chat] 근거 없음 → 거절 문구로 대체";
  const refused = { text: `${NOT_FOUND_TEXT}. ${NOT_FOUND_HINT}`, item_ids: [], citations: [] };

  it("카드 0개 + 단정 문장 → 정해진 거절 문구와 안내 한 줄, 로그에 대체 기록(질문·답 내용 없음)", async () => {
    create.mockResolvedValueOnce(search({ keyword: "시험" }));
    create.mockResolvedValueOnce(answer("추가한 공지에서 시험 일정은 찾지 못했어요. 다음 달 시험은 없어요."));
    const result = done(await ask({ question: "비밀 질문 다음 달 시험 언제야?" }));
    expect(result).toEqual(refused);
    expect(result.text).not.toMatch(/없어요/);
    expect(logs).toContain(REPLACED);
    expect(logs.join("")).not.toMatch(/비밀|시험 일정/);
  });

  it("카드가 있으면 문장을 그대로 두고 대체 로그도 없다", async () => {
    create.mockResolvedValueOnce(answer("과제는 12/11 23:59까지예요", ["d1"]));
    const result = done(await ask());
    expect(result).toEqual({ text: "과제는 12/11 23:59까지예요", item_ids: ["d1"], citations: [] });
    expect(logs).not.toContain(REPLACED);
  });

  it("카드를 냈지만 검증(없는 항목 id)에서 모두 빠져 0개가 되면 거절 문구로 바꾼다", async () => {
    create.mockResolvedValueOnce(answer("시험은 3층 강당에서 봐요", ["ghost-1", "ghost-2"]));
    expect(done(await ask())).toEqual(refused);
    expect(logs).toContain(REPLACED);
  });

  it("이미 정해진 거절 문구면 그대로 두고 로그도 없다", async () => {
    create.mockResolvedValueOnce(answer(NOT_FOUND_TEXT));
    expect(done(await ask())).toEqual({ text: NOT_FOUND_TEXT, item_ids: [], citations: [] });
    expect(logs).not.toContain(REPLACED);
  });
});
