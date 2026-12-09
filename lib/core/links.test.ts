import { describe, expect, it } from "vitest";
import { verifyFacts, verifyLinks } from "./links";

const raw =
  "3층 세미나실에서 특강이 열립니다. 구글폼 (https://forms.gle/sowhat-demo)으로 신청해 주세요. 30석 선착순이며 참가비는 10,000원, PPT, PDF 등으로 제출. 안내: https://ex.com/a?q=1. 끝";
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
      expect(verifyFacts([fact(value)], raw)).toEqual([fact(value)]);
    },
  );

  it.each(["4층 세미나실", "3층 대강당", "50석", "0석", "Zoom", "PPT 또는 HWP", " ", "·"])(
    "원문에 없으면 제외: %j",
    (value) => {
      expect(verifyFacts([fact(value)], raw)).toEqual([]);
    },
  );

  it("40자를 넘는 값은 제외", () => {
    const long = "선착순 ".repeat(11).trim();
    expect(verifyFacts([fact(long)], raw)).toEqual([]);
  });

  it("D2: 추천 이름과 10자 이내 이름은 그대로, 그 밖은 '기타'", () => {
    const labels = ["신청 방법", "드레스코드", "아주아주아주긴이름입니다", "  "];
    const out = verifyFacts(labels.map((l) => fact("구글폼", l)), raw);
    expect(out.map((f) => f.label)).toEqual(["신청 방법", "드레스코드", "기타", "기타"]);
  });

  it("최대 6개", () => {
    expect(verifyFacts(Array.from({ length: 8 }, () => fact("구글폼")), raw)).toHaveLength(6);
  });
});
