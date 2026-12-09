import { describe, expect, it } from "vitest";
import { addDays, monthGrid, monthOf, shiftMonth, startOfWeek, weekDates } from "./calendar";

describe("달력 날짜 계산 (FR-21)", () => {
  it("날짜를 더하고 빼며 달·해를 넘긴다", () => {
    expect(addDays("2026-12-09", 1)).toBe("2026-12-10");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("주는 월요일에 시작한다", () => {
    expect(startOfWeek("2026-12-09")).toBe("2026-12-07"); // 수 → 월
    expect(startOfWeek("2026-12-07")).toBe("2026-12-07");
    expect(startOfWeek("2026-12-13")).toBe("2026-12-07"); // 일 → 그 주 월
    expect(weekDates("2026-12-09")).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  it("달을 옮긴다", () => {
    expect(monthOf("2026-12-09")).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("2026년 12월 격자: 월요일 시작, 5주, 앞뒤 칸은 이웃 달", () => {
    const grid = monthGrid("2026-12");
    expect(grid).toHaveLength(5);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid[0][0]).toBe("2026-11-30"); // 12/1은 화요일
    expect(grid[0][1]).toBe("2026-12-01");
    expect(grid[4][6]).toBe("2027-01-03");
  });

  it("6주가 필요한 달도 있다", () => {
    expect(monthGrid("2026-08")).toHaveLength(6); // 8/1이 토요일
  });
});
