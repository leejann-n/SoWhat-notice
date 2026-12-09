import { describe, expect, it } from "vitest";
import { exampleBResult } from "./exampleResult";

describe("예시 B 미리 저장한 결과 (FR-23)", () => {
  const result = exampleBResult("2026-12-09");

  it("모든 근거가 원문의 그 위치에 있다", () => {
    for (const item of result.items) {
      const { quote, start, end } = item.evidence!;
      expect(result.rawText.slice(start, end)).toBe(quote);
    }
  });

  it("상대 날짜를 공지 날짜 기준으로 계산한다", () => {
    const due = (id: string) => result.items.find((i) => i.id === id)!.due!;
    expect(due("ex-apply")).toMatchObject({ date: "2026-12-09", time: "23:00" });
    expect(due("ex-attend")).toMatchObject({ date: "2026-12-10", time: "19:00" });
    expect(due("ex-review").date).toBe("2026-12-18"); // 다음 주 금요일
    expect(exampleBResult("2026-12-31").items[1].due!.date).toBe("2027-01-01");
  });

  it("구글폼 링크는 원문에 있는 주소다", () => {
    const apply = result.items.find((i) => i.id === "ex-apply")!;
    expect(result.rawText).toContain(apply.memo.links[0].url);
  });

  it("마감 3 · 할 일 1 · 놓치면 2 · 금지 1", () => {
    const count = (type: string) => result.items.filter((i) => i.type === type).length;
    expect([count("deadline"), count("todo"), count("risk"), count("dont")]).toEqual([3, 1, 2, 1]);
  });
});
