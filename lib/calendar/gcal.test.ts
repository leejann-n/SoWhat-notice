import { describe, expect, it } from "vitest";
import { makeItem, NOTICE } from "./fixtures";
import { desiredEvents, parseReminders, planSync, reminderMinutes, stableStringify, type GoogleEventBody } from "./gcal";

const hash = (t: string) => `h${t.length}:${[...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1000003, 7)}`;
const opts = { reminders: ["30m"] as const, appOrigin: "https://app.test", hash };

describe("parseReminders", () => {
  it("알려진 값만 남기고, 배열이 아니면 기본(30분 전)", () => {
    expect(parseReminders(["1d", "30m", "zzz"])).toEqual(["30m", "1d"]);
    expect(parseReminders([])).toEqual([]);
    expect(parseReminders(null)).toEqual(["30m"]);
  });
});

describe("reminderMinutes", () => {
  it("시간 일정은 시작(마감 30분 전) 기준, 종일은 그날 0시 기준", () => {
    expect(reminderMinutes("30m", false)).toBe(0);
    expect(reminderMinutes("1d", false)).toBe(1470);
    expect(reminderMinutes("30m", true)).toBe(0);
    expect(reminderMinutes("1d", true)).toBe(1440);
  });
});

describe("desiredEvents", () => {
  const [event] = desiredEvents([NOTICE], opts);
  it("마감 30분 전~마감 시각, 서울 시간대, 체크리스트와 앱 링크", () => {
    expect(event.itemId).toBe("d1");
    expect(event.body.summary).toBe("[마감] PRD 문서 제출");
    expect(event.body.start).toEqual({ dateTime: "2026-12-09T12:00:00+09:00", timeZone: "Asia/Seoul" });
    expect(event.body.end).toEqual({ dateTime: "2026-12-09T12:30:00+09:00", timeZone: "Asia/Seoul" });
    expect(event.body.description).toContain("☐ 제목을 [이름]");
    expect(event.body.description).toContain("앱에서 보기: https://app.test/notice/n1");
    expect(event.body.reminders).toEqual({ useDefault: false, overrides: [{ method: "popup", minutes: 0 }] });
    expect(event.body.extendedProperties.private).toMatchObject({ sowhat: "1", itemId: "d1" });
  });
  it("할 일·날짜 없는 마감은 만들지 않고, 완료한 마감은 ✓", () => {
    const items = [
      makeItem({ id: "a", type: "deadline", text: "날짜 없음" }),
      makeItem({ id: "b", type: "todo", text: "할 일", due: { date: "2026-12-10", raw: "" } }),
      makeItem({ id: "c", type: "deadline", text: "끝낸 마감", done: true, due: { date: "2026-12-10", raw: "" } }),
    ];
    const out = desiredEvents([{ id: "n", title: "t", items }], opts);
    expect(out.map((e) => e.itemId)).toEqual(["c"]);
    expect(out[0].body.summary).toBe("✓ [마감] 끝낸 마감");
    expect(out[0].body.start).toEqual({ date: "2026-12-10" });
    expect(out[0].body.end).toEqual({ date: "2026-12-11" });
  });
  it("같은 입력이면 같은 지문, 시각·알림·완료가 바뀌면 지문도 바뀐다", () => {
    const fp = (e: ReturnType<typeof desiredEvents>) => e[0].body.extendedProperties.private.fp;
    const base = fp(desiredEvents([NOTICE], opts));
    expect(fp(desiredEvents([NOTICE], opts))).toBe(base);
    expect(fp(desiredEvents([NOTICE], { ...opts, reminders: ["30m", "1d"] }))).not.toBe(base);
    const moved = { ...NOTICE, items: NOTICE.items.map((i) => (i.id === "d1" ? { ...i, due: { date: "2026-12-10", time: "12:30", raw: "" } } : i)) };
    expect(fp(desiredEvents([moved], opts))).not.toBe(base);
    const done = { ...NOTICE, items: NOTICE.items.map((i) => (i.id === "d1" ? { ...i, done: true } : i)) };
    expect(fp(desiredEvents([done], opts))).not.toBe(base);
  });
});

describe("서울 19:00 마감 → 구글 일정 18:30~19:00 (Asia/Seoul)", () => {
  it("시각에 +09:00 오프셋과 Asia/Seoul을 함께 보내 어느 쪽으로 읽어도 같은 순간이다", () => {
    const item = makeItem({ id: "s", type: "deadline", text: "특강", due: { date: "2026-12-10", time: "19:00", raw: "" } });
    const [event] = desiredEvents([{ id: "n", title: "t", items: [item] }], opts);
    expect(event.body.start).toEqual({ dateTime: "2026-12-10T18:30:00+09:00", timeZone: "Asia/Seoul" });
    expect(event.body.end).toEqual({ dateTime: "2026-12-10T19:00:00+09:00", timeZone: "Asia/Seoul" });
    // 같은 순간을 UTC로 바꾸면 09:30Z~10:00Z (구글이 오프셋을 보고 계산하는 값)
    expect(new Date((event.body.start as { dateTime: string }).dateTime).toISOString()).toBe("2026-12-10T09:30:00.000Z");
    expect(new Date((event.body.end as { dateTime: string }).dateTime).toISOString()).toBe("2026-12-10T10:00:00.000Z");
  });
});

describe("stableStringify", () => {
  it("키 순서와 상관없이 같다", () => {
    expect(stableStringify({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(stableStringify({ a: [2, { c: 2, d: 1 }], b: 1 }));
  });
});

describe("planSync", () => {
  const want = (id: string, fp: string) => ({ id, body: { extendedProperties: { private: { fp } } } as unknown as GoogleEventBody });
  it("없으면 만들고, 지문이 다르면 고치고, 원하지 않는 건 지운다", () => {
    const plan = planSync(
      [want("a", "1"), want("b", "2"), want("c", "3")],
      [{ id: "a", fp: "1" }, { id: "b", fp: "old" }, { id: "x", fp: "9" }],
    );
    expect(plan.create.map((e) => e.id)).toEqual(["c"]);
    expect(plan.update.map((e) => e.id)).toEqual(["b"]);
    expect(plan.remove).toEqual(["x"]);
    expect(plan.unchanged).toBe(1);
  });
  it("지문이 없는 기존 일정도 고친다", () => {
    expect(planSync([want("a", "1")], [{ id: "a", fp: null }]).update).toHaveLength(1);
  });
});
