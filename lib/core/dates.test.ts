import { describe, expect, it } from "vitest";
import { formatMonthDay, hasTimeExpression, parseTime, resolveRelative, todayInSeoul, validateDue } from "./dates";

const NOTICE = "2026-12-09"; // 수요일

describe("todayInSeoul", () => {
  it("UTC로는 전날이어도 서울 00:10이면 서울 날짜", () => {
    expect(todayInSeoul(new Date("2026-12-08T15:10:00Z"))).toBe("2026-12-09");
  });

  it("인자가 없으면 지금 기준 YYYY-MM-DD", () => {
    expect(todayInSeoul()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("resolveRelative", () => {
  it.each([
    ["오늘", "2026-12-09"],
    ["내일", "2026-12-10"],
    ["모레", "2026-12-11"],
    ["내일모레", "2026-12-11"],
    ["3일 후", "2026-12-12"],
    ["30일 뒤", "2027-01-08"],
    ["이번 주 금요일", "2026-12-11"],
    ["이번주 월요일", "2026-12-07"],
    ["이번 주 일요일", "2026-12-13"],
    ["다음 주 화요일", "2026-12-15"],
    ["다음 주 금요일까지", "2026-12-18"],
    ["내일 오후 7시", "2026-12-10"],
    ["오늘부터 모레까지", "2026-12-11"],
  ])("%s → %s", (expr, expected) => {
    expect(resolveRelative(expr, NOTICE)).toBe(expected);
  });

  it("일요일 공지에서도 주는 월요일에 시작한다", () => {
    expect(resolveRelative("이번 주 월요일", "2026-12-13")).toBe("2026-12-07");
    expect(resolveRelative("다음 주 월요일", "2026-12-13")).toBe("2026-12-14");
  });

  it.each(["12월 15일", "다다음 주 화요일", "추후 공지", "12월 15일(화) 오늘", "12월 3일 후 발표"])(
    "코드가 계산하지 않는 표현은 null: %s",
    (expr) => {
      expect(resolveRelative(expr, NOTICE)).toBeNull();
    },
  );
});

describe("요일만 있는 날짜 (D16)", () => {
  it.each([
    ["금요일", "2026-12-11"],
    ["수요일", "2026-12-09"], // 공지 당일
    ["월요일", "2026-12-14"],
    ["금요일까지 제출해 주세요", "2026-12-11"],
    ["수요일 오후 3시", "2026-12-09"],
    ["월요일부터 금요일까지", "2026-12-11"],
  ])("%s → %s (짐작 표시)", (expr, date) => {
    expect(resolveRelative(expr, NOTICE)).toBe(date);
    expect(validateDue(expr, "2026-01-01", NOTICE)).toEqual({ date, valid: true, ambiguous: true });
  });

  it.each([
    "다다음 주 화요일",
    "지난주 금요일",
    "매주 금요일",
    "다음 주 중 금요일",
    "다음 달 금요일",
    "15일 수요일",
    "12.15 화요일",
    "12월 중 금요일",
  ])("다른 날짜 단서가 있으면 요일만으로 짐작하지 않는다: %s", (expr) => {
    expect(resolveRelative(expr, NOTICE)).toBeNull();
  });

  it("이번·다음 주나 직접 적은 날짜는 짐작이 아니다", () => {
    expect(validateDue("다음 주 화요일", undefined, NOTICE)).toEqual({ date: "2026-12-15", valid: true });
    expect(validateDue("12월 11일 금요일", undefined, NOTICE)).toEqual({ date: "2026-12-11", valid: true });
  });
});

describe("validateDue (FR-09)", () => {
  it.each([
    ["내일", "2026-12-10"],
    ["이번 주 금요일", "2026-12-11"],
    ["다음 주 화요일", "2026-12-15"],
  ])("상대 표현 %s는 AI 값 대신 코드 계산값", (raw, date) => {
    expect(validateDue(raw, "2026-01-01", NOTICE)).toEqual({ date, valid: true });
  });

  it("'1월 5일'은 다음 해", () => {
    expect(validateDue("1월 5일", "2026-01-05", NOTICE)).toEqual({ date: "2027-01-05", valid: true });
  });

  it("AI 값이 없으면 월·일에서 계산한다", () => {
    expect(validateDue("1월 5일", undefined, NOTICE)).toEqual({ date: "2027-01-05", valid: true });
    expect(validateDue("12/15까지", undefined, NOTICE)).toEqual({ date: "2026-12-15", valid: true });
  });

  it("'12월 9일(목)'은 요일 불일치", () => {
    expect(validateDue("12월 9일(목)", "2026-12-09", NOTICE)).toEqual({ date: "2026-12-09", valid: false });
  });

  it.each(["12월 9일(수)", "12월 9일 (수요일)", "12월 9일 수요일", "12/7(월)~12/9(수)"])("요일이 맞으면 통과: %s", (raw) => {
    expect(validateDue(raw, "2026-12-09", NOTICE).valid).toBe(true);
  });

  it("30일 이내 과거는 올해 그대로(범위 -7일 밖이면 실패)", () => {
    expect(validateDue("12월 2일", "2026-12-02", NOTICE)).toEqual({ date: "2026-12-02", valid: true });
    expect(validateDue("12월 1일", "2026-12-01", NOTICE)).toEqual({ date: "2026-12-01", valid: false });
  });

  it("연도가 적혀 있으면 넘기지 않는다", () => {
    expect(validateDue("2026년 1월 5일", "2026-01-05", NOTICE)).toEqual({ date: "2026-01-05", valid: false });
  });

  it("+365일까지만 통과", () => {
    expect(validateDue("", "2027-12-09", NOTICE).valid).toBe(true);
    expect(validateDue("", "2027-12-10", NOTICE).valid).toBe(false);
  });

  it("없는 날짜는 값은 두고 실패", () => {
    expect(validateDue("2월 30일", "2027-02-30", NOTICE)).toEqual({ date: "2027-02-30", valid: false });
    expect(validateDue("2월 30일", undefined, NOTICE).valid).toBe(false);
  });

  it.each([
    ["추후 공지", undefined],
    ["", "다음주"],
  ])("날짜를 알 수 없으면 date null: %j %j", (raw, ai) => {
    expect(validateDue(raw, ai, NOTICE)).toEqual({ date: null, valid: false });
  });
});

describe("parseTime", () => {
  it.each([
    ["오후 3시", "15:00"],
    ["정오", "12:00"],
    ["자정", "23:59"],
    ["밤 12시", "23:59"],
    ["오후 12:30", "12:30"],
    ["오전 12시", "00:00"],
    ["오전 9시 5분", "09:05"],
    ["오늘 밤 11시", "23:00"],
    ["저녁 7시 반", "19:30"],
    ["낮 1시", "13:00"],
    ["새벽 2시", "02:00"],
    ["12월 9일 18:00까지", "18:00"],
  ])("%s → %s", (expr, expected) => {
    expect(parseTime(expr)).toBe(expected);
  });

  it.each(["내일", "3시간 안에", "7시", "오후 1시~3시", "25:00", "오후 3시 70분"])("확실하지 않으면 null: %s", (expr) => {
    expect(parseTime(expr)).toBeNull();
  });
});

describe("hasTimeExpression", () => {
  it.each(["오후 3시", "7시 반", "12월 9일 18:00", "10분 뒤", "정오까지", "자정", "내일 오전", "금요일 오후"])(
    "'%s'에는 시각 표현이 있다",
    (raw) => expect(hasTimeExpression(raw)).toBe(true),
  );

  it.each(["내일", "12월 15일(화)까지", "금요일까지", "다음 주 월요일", "시험 시작 전", "일시 미정", ""])(
    "'%s'에는 시각 표현이 없다",
    (raw) => expect(hasTimeExpression(raw)).toBe(false),
  );
});

describe("formatMonthDay", () => {
  it("'M/D(요일)'로 쓴다 (앞의 0은 뺀다)", () => {
    expect(formatMonthDay("2026-12-09")).toBe("12/9(수)");
    expect(formatMonthDay("2027-01-05")).toBe("1/5(화)");
  });
});

describe("formatDue", () => {
  it("날짜와 시각을 12/10(목) 19:00 모양으로", async () => {
    const { formatDue } = await import("./dates");
    expect(formatDue({ date: "2026-12-10", time: "19:00" })).toBe("12/10(목) 19:00");
    expect(formatDue({ date: "2026-12-10" })).toBe("12/10(목)");
  });
});
