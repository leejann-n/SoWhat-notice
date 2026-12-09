import { describe, expect, it } from "vitest";
import { verifyFacts, verifyLinks } from "./links";

const raw =
  "3층 세미나실에서 특강이 열립니다. 구글폼 (https://forms.gle/sowhat-demo)으로 신청해 주세요. 30석 선착순이며 참가비는 10,000원, PPT, PDF 등으로 제출. 안내: https://ex.com/a?q=1. 끝";
const NOTICE = "2026-12-09"; // 수요일
const link = (url: string, label = "신청") => ({ url, label });

describe("verifyLinks (FR-35)", () => {
  it("원문에 있는 http(s) 주소는 통과", () => {
    const links = [link("https://forms.gle/sowhat-demo"), link("https://ex.com/a?q=1")];
    expect(verifyLinks(links, raw)).toEqual(links);
  });

  it.each([
    "https://evil.com",
    "https://forms.gle/sowhat",
    "https://ex.com/a",
    "http://forms.gle/sowhat-demo",
    "forms.gle/sowhat-demo",
  ])("원문에 없는 주소는 제외: %s", (url) => {
    expect(verifyLinks([link(url)], raw)).toEqual([]);
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "ftp://a.com"])(
    "원문에 적혀 있어도 차단: %s",
    (url) => {
      expect(verifyLinks([link(url)], `여기 ${url} 참고`)).toEqual([]);
    },
  );

  it("앞부분만 맞고 뒤에 더 이어지면 제외", () => {
    expect(verifyLinks([link("https://ko.wikipedia.org/wiki/")], "https://ko.wikipedia.org/wiki/서울")).toEqual([]);
    expect(verifyLinks([link("https://a.com")], "https://a.com.evil.net")).toEqual([]);
  });

  it("중복은 하나, 최대 3개, 빈 이름은 도메인", () => {
    const urls = [1, 2, 3, 4].map((n) => `https://a.com/${n}`);
    const text = urls.join(" ");
    const out = verifyLinks([link(urls[0], " "), ...urls.map((u) => link(u))], text);
    expect(out.map((l) => l.url)).toEqual(urls.slice(0, 3));
    expect(out[0].label).toBe("a.com");
  });
});

describe("verifyFacts (FR-35)", () => {
  const fact = (value: string, label = "장소") => ({ label, value });

  it.each(["3층 세미나실", "30석 · 선착순", "10000원", "10,000원", "PPT 또는 PDF", "ppt", "구글폼"])(
    "숫자·고유명사가 원문에 있으면 통과: %s",
    (value) => {
      expect(verifyFacts([fact(value)], raw, NOTICE)).toEqual([fact(value)]);
    },
  );

  it.each(["4층 세미나실", "3층 대강당", "50석", "0석", "Zoom", "PPT 또는 HWP", " ", "·"])(
    "원문에 없으면 제외: %j",
    (value) => {
      expect(verifyFacts([fact(value)], raw, NOTICE)).toEqual([]);
    },
  );

  it("40자를 넘는 값은 제외", () => {
    const long = "선착순 ".repeat(11).trim();
    expect(verifyFacts([fact(long)], raw, NOTICE)).toEqual([]);
  });

  it("D2: 추천 이름과 10자 이내 이름은 그대로, 그 밖은 '기타'", () => {
    const labels = ["신청 방법", "드레스코드", "아주아주아주긴이름입니다", "  "];
    const out = verifyFacts(labels.map((l) => fact("구글폼", l)), raw, NOTICE);
    expect(out.map((f) => f.label)).toEqual(["신청 방법", "드레스코드", "기타", "기타"]);
  });

  it("최대 6개", () => {
    expect(verifyFacts(Array.from({ length: 8 }, () => fact("구글폼")), raw, NOTICE)).toHaveLength(6);
  });
});

describe("verifyFacts: 요일만 있는 일시 (D16)", () => {
  const check = (value: string, raw: string, text: string) =>
    verifyFacts([{ label: "일시", value, raw }], text, NOTICE);

  it.each([
    ["12/11(금)", "금요일"],
    ["12/9(수) 15:00", "수요일 오후 3시"],
    ["12/14(월)", "월요일"],
  ])("공지 날짜 이후 가장 가까운 요일이면 통과: %s ← %s", (value, raw) => {
    expect(check(value, raw, `${raw}까지 내 주세요`)).toEqual([{ label: "일시", value }]);
  });

  it("다른 주의 요일이면 제외", () => {
    expect(check("12/18(금)", "금요일", "금요일까지")).toEqual([]);
  });

  it.each(["다음 주 금요일까지", "매주 금요일", "다음 주 중 금요일"])(
    "원문에서 '주'가 붙은 요일을 잘라 온 raw는 제외: %s",
    (text) => {
      expect(check("12/11(금)", "금요일", text)).toEqual([]);
    },
  );
});

describe("verifyFacts: 날짜·시각 값 (D8)", () => {
  const text = "내일 오후 7시 특강. 신청은 오늘 밤 11시까지. 후기는 다음 주 금요일까지. 발표 12월 21일(월) 15:00, 3시 모임, 19:00 입장";
  const check = (value: string, raw?: string) => verifyFacts([{ label: "일시", value, raw }], text, NOTICE);

  it.each([
    ["12/10(목) 19:00", "내일 오후 7시"],
    ["12/10 19:00", "내일 오후 7시"],
    ["12/10(목)", "내일 오후 7시"],
    ["19:00", "내일 오후 7시"],
    ["12월 10일(목) 오후 7시", "내일 오후 7시"],
    ["2026-12-10 19:00", "내일 오후 7시"],
    ["12/9(수) 23:00", "오늘 밤 11시"],
    ["12/18(금)", "다음 주 금요일"],
    ["12/21(월) 15:00", "12월 21일(월) 15:00"],
  ])("다시 계산해 일치하면 통과하고 value를 보여 준다: %s ← %s", (value, raw) => {
    expect(check(value, raw)).toEqual([{ label: "일시", value }]);
  });

  it.each<[value: string, raw: string | undefined, reason: string]>([
    ["12/11(금) 19:00", "내일 오후 7시", "날짜가 다름"],
    ["12/10(금) 19:00", "내일 오후 7시", "요일이 다름"],
    ["12/10(목) 20:00", "내일 오후 7시", "시각이 다름"],
    ["2027-12-10 19:00", "내일 오후 7시", "연도가 다름"],
    ["12/10(목) 19:00", "모레 오후 7시", "raw가 원문에 없음"],
    ["12/10(목) 19:00", undefined, "raw가 없음"],
    ["12/10(목)", "3시 모임", "raw에서 날짜를 계산할 수 없음"],
    ["15:00", "3시 모임", "오전·오후를 알 수 없음"],
    ["2/21", "2월 21일", "raw가 다른 숫자의 일부"],
    ["12/21(월) 16:00", "12월 21일(월) 15:00", "원문 시각과 다름"],
  ])("제외: %s ← %s (%s)", (value, raw) => {
    expect(check(value, raw)).toEqual([]);
  });

  it.each(["내일 7시", "오늘까지", "다음 주 금요일", "3일 후"])(
    "상대 표현 값은 원문에 있어도 제외(나중에 틀린 말이 됨): %s",
    (value) => {
      expect(verifyFacts([{ label: "일시", value }], value, NOTICE)).toEqual([]);
    },
  );
});
