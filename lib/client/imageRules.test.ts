import { describe, expect, it } from "vitest";
import { addImages } from "./imageRules";

const file = (name: string, type = "image/png", size = 10) =>
  new File([new Uint8Array(size)], name, { type });

describe("addImages (FR-02)", () => {
  it("올린 순서대로 받는다", () => {
    const { accepted, messages } = addImages(0, [file("a.png"), file("b.jpg", "image/jpeg"), file("c.webp", "image/webp")]);
    expect(accepted.map((f) => f.name)).toEqual(["a.png", "b.jpg", "c.webp"]);
    expect(messages).toEqual([]);
  });

  it("4장째는 거부하고 3장까지만 받는다", () => {
    const { accepted, messages } = addImages(2, [file("a.png"), file("b.png"), file("c.png")]);
    expect(accepted.map((f) => f.name)).toEqual(["a.png"]);
    expect(messages).toEqual(["최대 3장까지 올릴 수 있어요"]);
  });

  it("이미 3장이면 하나도 못 받는다", () => {
    expect(addImages(3, [file("a.png")])).toEqual({ accepted: [], messages: ["최대 3장까지 올릴 수 있어요"] });
  });

  it("다른 형식은 그 파일만 거부한다", () => {
    const { accepted, messages } = addImages(0, [file("a.heic", "image/heic"), file("b.png"), file("c.gif", "image/gif")]);
    expect(accepted.map((f) => f.name)).toEqual(["b.png"]);
    expect(messages).toEqual(["PNG, JPG, WEBP 파일만 올릴 수 있어요"]);
  });

  it("10MB를 넘는 파일만 거부한다 (정확히 10MB는 통과)", () => {
    const tenMb = 10 * 1024 * 1024;
    const { accepted, messages } = addImages(0, [file("ok.png", "image/png", tenMb), file("big.png", "image/png", tenMb + 1)]);
    expect(accepted.map((f) => f.name)).toEqual(["ok.png"]);
    expect(messages).toEqual(["이미지는 장당 10MB까지 올릴 수 있어요"]);
  });

  it("같은 문구는 한 번만, 빈 파일은 형식 오류로 센다", () => {
    const { messages } = addImages(0, [file("a.heic", "image/heic"), file("b.heic", "image/heic"), file("c.png", "image/png", 0)]);
    expect(messages).toEqual(["PNG, JPG, WEBP 파일만 올릴 수 있어요"]);
  });
});
