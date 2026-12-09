import { describe, expect, it } from "vitest";
import { getDday } from "./dday";

const seoul = (value: string) => new Date(`${value}:00+09:00`);

describe("getDday (FR-19)", () => {
  it("12/9 23:00 기준 12/10 마감은 D-1", () => {
    expect(getDday({ date: "2026-12-10" }, seoul("2026-12-09T23:00"))).toEqual({ label: "D-1", kind: "warn" });
  });

  it("12/9 13:00 기준 12/9 12:30 마감은 지남", () => {
    expect(getDday({ date: "2026-12-09", time: "12:30" }, seoul("2026-12-09T13:00"))).toEqual({
      label: "지남",
      kind: "hot",
    });
  });

  it("오늘 마감은 D-DAY와 시각", () => {
    expect(getDday({ date: "2026-12-09", time: "12:30" }, seoul("2026-12-09T09:00"))).toEqual({
      label: "D-DAY",
      time: "12:30",
      kind: "hot",
    });
  });

  it("시간 없는 오늘 마감은 23:59까지 D-DAY", () => {
    expect(getDday({ date: "2026-12-09" }, seoul("2026-12-09T23:59"))).toEqual({ label: "D-DAY", kind: "hot" });
    expect(getDday({ date: "2026-12-09" }, seoul("2026-12-10T00:00")).label).toBe("지남");
  });

  it.each([
    ["2026-12-12", "D-3", "warn"],
    ["2026-12-13", "D-4", "gray"],
    ["2027-01-05", "D-27", "gray"],
  ])("%s → %s %s", (date, label, kind) => {
    expect(getDday({ date }, seoul("2026-12-09T09:00"))).toEqual({ label, kind });
  });

  it("UTC 날짜가 아니라 서울 날짜로 센다", () => {
    expect(getDday({ date: "2026-12-10" }, new Date("2026-12-09T15:30:00Z")).label).toBe("D-DAY");
  });
});
