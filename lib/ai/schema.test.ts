import { describe, expect, it } from "vitest";
import { aiResultSchema } from "./schema";

const item = { type: "todo", text: "충전기 챙기기", quote: "충전기를 챙기세요", confidence: "high" };
const result = (over: object = {}) => ({ is_notice: true, title: "안내", items: [{ ...item, ...over }] });

describe("aiResultSchema", () => {
  it("memo가 없으면 빈 링크·정보로 채운다", () => {
    expect(aiResultSchema.parse(result()).items[0].memo).toEqual({ links: [], facts: [] });
  });

  it("선택 값이 null이어도 받는다", () => {
    const parsed = aiResultSchema.safeParse(result({ detail: null, due_raw: null, due_date: null, due_time: null }));
    expect(parsed.success).toBe(true);
  });

  it("60자를 넘는 text는 거절하지 않는다(자르기는 후처리)", () => {
    expect(aiResultSchema.safeParse(result({ text: "가".repeat(80) })).success).toBe(true);
  });

  it.each([{ type: "info" }, { confidence: "maybe" }, { quote: undefined }, { text: "" }])(
    "형식이 틀리면 거절한다: %o",
    (over) => {
      expect(aiResultSchema.safeParse(result(over)).success).toBe(false);
    },
  );
});
