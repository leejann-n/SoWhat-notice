// @vitest-environment node
// 정답 파일 자체의 검사. 사람이 고친 뒤에도 오타를 잡는다.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findEvidence } from "@/lib/core/evidence";
import { normalizeText } from "@/lib/core/normalize";
import { loadCases } from "./answers";

const cases = loadCases(join(__dirname));

describe("평가 세트", () => {
  it("텍스트 15건과 이미지 5건이다", () => {
    expect(cases.map((c) => c.id)).toEqual(
      Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, "0")),
    );
    expect(cases.filter((c) => c.file.endsWith(".txt"))).toHaveLength(15);
    expect(cases.filter((c) => c.file.endsWith(".png"))).toHaveLength(5);
  });

  it("공지 날짜가 meta.json과 같다", () => {
    for (const c of cases) expect(c.answer.noticeDate, c.id).toBe(c.noticeDate);
  });

  it("텍스트 공지의 근거는 원문에서 찾을 수 있다", () => {
    for (const c of cases.filter((c) => c.file.endsWith(".txt"))) {
      const raw = normalizeText(readFileSync(c.path, "utf8"));
      for (const gold of c.answer.items) {
        expect(findEvidence(raw, gold.quote), `${c.id} ${gold.quote}`).not.toBeNull();
      }
    }
  });

  it("14번은 공지가 아니고 항목이 없다", () => {
    expect(cases[13].answer).toMatchObject({ isNotice: false, items: [] });
  });

  it("06번은 요일이 틀린 마감에 확인 필요를 기대한다", () => {
    expect(cases[5].answer.items.filter((i) => i.expectReview)).toMatchObject([
      { due_date: "2026-12-18", due_time: "21:00" },
    ]);
  });

  it("묶음 정답은 7개다", () => {
    expect(
      cases.flatMap((c) => c.answer.items.filter((i) => i.group).map(() => c.id)),
    ).toEqual(["04", "05", "07", "08", "11", "12", "17"]);
  });

  it("표에 없던 5개는 optional이다", () => {
    const added = [
      ["05", "2026-12-16"],
      ["06", "2027-01-04"],
      ["13", "2026-12-28"],
      ["17", "2026-12-17"],
      ["20", "2026-12-16"],
    ];
    for (const [id, date] of added) {
      const found = cases[Number(id) - 1].answer.items.filter(
        (i) => i.optional && i.due_date === date,
      );
      expect(found, id).toHaveLength(1);
    }
  });

  it("마감 정답에는 날짜가 있다", () => {
    for (const c of cases) {
      for (const gold of c.answer.items.filter((i) => i.type === "deadline")) {
        expect(gold.due_date, `${c.id} ${gold.text}`).toBeDefined();
      }
    }
  });
});
