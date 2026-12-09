import { describe, expect, it } from "vitest";
import { normalizeText } from "@/lib/core/normalize";
import { postProcess } from "@/lib/core/pipeline";
import { buildUserMessage, EXAMPLE_NOTICE, EXAMPLE_OUTPUT, SYSTEM_PROMPT } from "./prompt";
import { aiResultSchema } from "./schema";

describe("추출 프롬프트", () => {
  it.each([
    "원문에 없는 내용은 절대 만들지 않는다",
    "60자",
    "글자 그대로",
    "최대 2문장",
    "그 항목에 해당하는 부분만 인용",
    "due_raw",
    "due_date",
    "due_time",
    "23:59",
    "memo",
    '"low"',
    "is_notice",
    "{label, value, raw}",
    "12/10(목) 19:00",
    "장소·일시·금액·계좌·제출처·준비물·연락처·정원·신청 방법·기타",
    "save_items",
    "사용자가 할 행동이 없는 문장은 항목으로 만들지 않는다",
    "문의처·인사말·단순 일정 안내",
    "한 행동에 필요한 여러 서류·물건은 한 항목으로 묶고 세부는 detail에 쓴다",
    "딸린 불이익",
    "그 항목의 detail에 넣고 risk를 따로 만들지 않는다",
    "공지 전체에 걸린 불이익만 risk로 만든다",
  ])("규칙에 '%s'가 있다", (phrase) => {
    expect(SYSTEM_PROMPT).toContain(phrase);
  });

  it("예시 공지 A와 기대 출력이 들어 있다", () => {
    expect(SYSTEM_PROMPT).toContain(EXAMPLE_NOTICE);
    expect(SYSTEM_PROMPT).toContain(JSON.stringify(EXAMPLE_OUTPUT));
  });

  it("예시 출력은 새 규칙을 따른다: 마감에 딸린 불이익은 detail에, risk를 따로 만들지 않는다", () => {
    const { items } = aiResultSchema.parse(EXAMPLE_OUTPUT);
    expect(items.some((i) => i.type === "risk")).toBe(false);
    expect(items[0].detail).toContain("미제출 시 이후 과정 참여가 어려울 수 있음");
    expect(items[0].detail!.length).toBeLessThanOrEqual(100);
  });

  it("예시 출력은 검증을 그대로 통과한다 (6개, 확인 필요 없음, 핵심 정보 유지)", () => {
    const raw = normalizeText(EXAMPLE_NOTICE);
    const parsed = aiResultSchema.parse(EXAMPLE_OUTPUT);
    const items = postProcess(parsed, raw, "2026-12-09");

    expect(items.map((i) => i.type)).toEqual(["deadline", "todo", "todo", "todo", "todo", "dont"]);
    expect(items.filter((i) => i.needsReview)).toEqual([]);
    expect(items.flatMap((i) => i.memo.facts)).toHaveLength(
      parsed.items.flatMap((i) => i.memo.facts).length,
    );
    // 항목마다 다른 부분을 인용한다 (D9)
    expect(new Set(items.map((i) => i.evidence?.quote)).size).toBe(6);
    // 날짜·시각 핵심 정보의 예가 있다 (D8)
    expect(parsed.items.flatMap((i) => i.memo.facts).some((f) => f.raw)).toBe(true);
  });

  it("공지 날짜와 요일, 원문을 함께 보낸다", () => {
    const message = buildUserMessage("내일까지 내세요", "2026-12-09");
    expect(message).toContain("2026-12-09 (수요일)");
    expect(message).toContain("<notice>\n내일까지 내세요\n</notice>");
  });
});
