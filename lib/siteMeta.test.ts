// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL, siteMetadata } from "./siteMeta";

const size = async (path: string) => {
  const { width, height } = await sharp(path).metadata();
  return [width, height];
};

describe("기본 메타데이터 (OG·트위터·아이콘)", () => {
  const meta = siteMetadata();

  it("제목과 설명이 정해진 문구다", () => {
    expect(SITE_TITLE).toBe("SoWhat? 그래서 뭐 해?");
    expect(SITE_DESCRIPTION).toBe("긴 공지를 붙여 넣으면 쭉이가 마감·할 일·놓치면·금지만 원문 근거와 함께 뽑아 주는 웹 서비스 「SoWhat? 그래서 뭐 해?」");
    expect(meta.description).toBe(SITE_DESCRIPTION);
  });

  it("OG: 제목·설명·1200×630 이미지가 있고, 주소는 절대 주소가 된다", () => {
    expect(String(meta.metadataBase)).toBe(`${SITE_URL}/`);
    expect(meta.openGraph).toMatchObject({ title: SITE_TITLE, description: SITE_DESCRIPTION, type: "website", locale: "ko_KR" });
    const images = meta.openGraph?.images as { url: string; width: number; height: number; alt: string }[];
    expect(images).toEqual([{ url: "/brand/og.png", width: 1200, height: 630, alt: expect.stringContaining("SoWhat?") }]);
  });

  it("트위터 카드는 큰 이미지다", () => {
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION, images: ["/brand/og.png"] });
  });

  it("아이콘 경로가 모두 실제 파일이고 크기가 맞다", async () => {
    const expected: Record<string, number[]> = {
      "public/brand/og.png": [1200, 630],
      "public/brand/favicon-32.png": [32, 32],
      "public/brand/favicon-16.png": [16, 16],
      "public/brand/apple-touch-icon.png": [180, 180],
      "public/brand/icon-192.png": [192, 192],
      "public/brand/icon-512.png": [512, 512],
    };
    for (const [path, dims] of Object.entries(expected)) {
      expect(existsSync(path), path).toBe(true);
      expect(await size(path), path).toEqual(dims);
    }
    const icons = meta.icons as { icon: { url: string; sizes: string }[]; apple: { url: string }[] };
    for (const { url } of [...icons.icon, ...icons.apple]) expect(existsSync(`public${url}`), url).toBe(true);
    expect(icons.icon.map((i) => i.url)).not.toContain("/favicon.ico"); // app/favicon.ico를 Next가 자동으로 넣으므로 중복 금지
    expect(icons.apple[0].url).toBe("/brand/apple-touch-icon.png");
  });

  it("favicon.ico에 32·16 두 장이 들어 있다", () => {
    const ico = readFileSync("app/favicon.ico");
    expect(ico.readUInt16LE(2)).toBe(1); // type: icon
    expect(ico.readUInt16LE(4)).toBe(2); // 이미지 2장
    expect([ico[6], ico[22]]).toEqual([32, 16]);
  });

  it("원본 두 장은 규격(1600×1000, 1024×1024)이다", async () => {
    expect(await size("public/brand/sowhat-cover.png")).toEqual([1600, 1000]);
    expect(await size("public/brand/sowhat-icon.png")).toEqual([1024, 1024]);
  });
});
