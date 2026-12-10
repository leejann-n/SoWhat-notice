import { describe, expect, it } from "vitest";
import { chatSystemPrompt } from "./chatPrompt";

const prompt = chatSystemPrompt(new Date("2026-12-10T03:00:00Z"));

describe("챗봇 시스템 프롬프트 규칙", () => {
  it("D41: 주제 낱말이 있으면 기간 표현이 있어도 topic으로 보라고 하고 예시를 든다", () => {
    expect(prompt).toContain("주제 낱말(시험·장소·준비물 등 특정 대상)이 있으면 기간 표현이 있어도 \"topic\"");
    expect(prompt).toContain('"다음 달 시험 언제야?"는 topic');
    expect(prompt).toContain('"다음 달 뭐 있어?"는 period');
  });
  it("D40: 참고 카드는 period일 때만, 가장 가까운 미완료 마감 1개만", () => {
    expect(prompt).toContain("질문이 period이고 그 기간에 해당 항목이 없을 때만");
    expect(prompt).toContain("가장 가까운 안 끝낸 마감(deadline) 1개");
    expect(prompt).toContain("topic 질문인데 해당 항목이 없으면");
  });
  it("오늘 날짜와 이번 주 범위를 알려 준다", () => {
    expect(prompt).toContain("2026-12-10");
    expect(prompt).toContain("2026-12-07 ~ 2026-12-13");
  });
});
