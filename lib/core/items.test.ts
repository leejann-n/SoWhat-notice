import { describe, expect, it } from "vitest";
import {
  acknowledgeItem,
  addItem,
  editItem,
  groupByType,
  makeDue,
  removeItem,
  restoreItem,
  validateDraft,
} from "./items";
import type { Item } from "./types";

const base: Item = {
  id: "a",
  type: "todo",
  text: "동의서 내기",
  evidence: { quote: "동의서", start: 0, end: 3 },
  needsReview: true,
  reviewReasons: ["low_confidence"],
  origin: "ai",
  done: false,
  memo: { links: [], facts: [] },
};
const mk = (id: string, type: Item["type"]): Item => ({ ...base, id, type });

describe("validateDraft", () => {
  it("문장이 비면 저장할 수 없다", () => {
    expect(validateDraft({ type: "todo", text: "   " })).toEqual({ canSave: false, dueError: null });
  });
  it("마감인데 일시가 없으면 안내 문구", () => {
    expect(validateDraft({ type: "deadline", text: "제출" })).toEqual({
      canSave: false,
      dueError: "마감 일시를 넣어 주세요",
    });
  });
  it("마감은 날짜만 있어도 된다", () => {
    expect(validateDraft({ type: "deadline", text: "제출", date: "2026-12-10" }).canSave).toBe(true);
  });
  it("다른 유형은 일시가 없어도 된다", () => {
    expect(validateDraft({ type: "risk", text: "감점" }).canSave).toBe(true);
  });
});

describe("makeDue", () => {
  it("날짜(와 시각)로 Due를 만든다", () => {
    expect(makeDue("2026-12-10", "19:00")).toEqual({ date: "2026-12-10", time: "19:00", raw: "12/10 19:00" });
    expect(makeDue("2026-12-10", "")).toEqual({ date: "2026-12-10", raw: "12/10" });
  });
  it("날짜가 없으면 undefined", () => {
    expect(makeDue("", "19:00")).toBeUndefined();
  });
});

describe("editItem", () => {
  it("고치면 확인 필요가 풀리고 근거·메모는 그대로", () => {
    const [next] = editItem([base], "a", { text: "동의서 제출", detail: "교무실" });
    expect(next).toMatchObject({ text: "동의서 제출", detail: "교무실", needsReview: false, reviewReasons: [] });
    expect(next.evidence).toEqual(base.evidence);
  });
  it("빈 detail은 지운다", () => {
    const [next] = editItem([{ ...base, detail: "x" }], "a", { detail: "  " });
    expect(next.detail).toBeUndefined();
  });
  it("없는 id면 그대로", () => {
    expect(editItem([base], "zzz", { text: "x" })).toEqual([base]);
  });
});

describe("acknowledgeItem", () => {
  it("[맞아요]는 확인 필요만 푼다", () => {
    const [next] = acknowledgeItem([base], "a");
    expect(next).toEqual({ ...base, needsReview: false, reviewReasons: [] });
  });
});

describe("addItem", () => {
  it("직접 추가: origin user, 근거 없음, 확인 필요 아님", () => {
    const items = addItem([base], "n1", { type: "deadline", text: " 후기 올리기 ", date: "2026-12-18" });
    expect(items).toHaveLength(2);
    expect(items[1]).toMatchObject({
      id: "n1",
      type: "deadline",
      text: "후기 올리기",
      origin: "user",
      evidence: null,
      needsReview: false,
      done: false,
      due: { date: "2026-12-18", raw: "12/18" },
      memo: { links: [], facts: [] },
    });
  });
});

describe("removeItem · restoreItem", () => {
  it("삭제하고 원래 자리로 되돌린다", () => {
    const items = [mk("a", "todo"), mk("b", "risk"), mk("c", "dont")];
    const removed = removeItem(items, "b");
    expect(removed?.items.map((i) => i.id)).toEqual(["a", "c"]);
    expect(removed?.index).toBe(1);
    expect(restoreItem(removed!.items, removed!.item, removed!.index).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
  it("없는 id는 null", () => {
    expect(removeItem([base], "zzz")).toBeNull();
  });
  it("이미 있는 id는 되돌려도 중복되지 않는다", () => {
    expect(restoreItem([base], base, 0)).toHaveLength(1);
  });
});

describe("groupByType", () => {
  it("마감 → 할 일 → 놓치면 → 금지 순서, 빈 그룹은 뺀다", () => {
    const groups = groupByType([mk("1", "dont"), mk("2", "todo"), mk("3", "deadline"), mk("4", "todo")]);
    expect(groups.map((g) => [g.type, g.items.map((i) => i.id)])).toEqual([
      ["deadline", ["3"]],
      ["todo", ["2", "4"]],
      ["dont", ["1"]],
    ]);
  });
});
