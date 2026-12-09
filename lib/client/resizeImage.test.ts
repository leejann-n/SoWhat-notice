import { afterEach, describe, expect, it, vi } from "vitest";
import { fitWithin, resizeImage } from "./resizeImage";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("fitWithin", () => {
  it.each([
    [4000, 3000, { width: 2000, height: 1500 }],
    [1000, 5000, { width: 400, height: 2000 }],
    [800, 600, { width: 800, height: 600 }],
    [9000, 1, { width: 2000, height: 1 }],
  ])("%i×%i", (w, h, expected) => {
    expect(fitWithin(w, h)).toEqual(expected);
  });
});

describe("resizeImage (FR-02)", () => {
  it("긴 변 2000px의 JPEG 파일로 바꾼다", async () => {
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 4000, height: 2000, close }));
    const context = { fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((done) => done(new Blob(["jpg"], { type: "image/jpeg" })));

    const result = await resizeImage(new File(["x"], "캡처.png", { type: "image/png" }));

    expect(result.name).toBe("캡처.jpg");
    expect(result.type).toBe("image/jpeg");
    expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2000, 1000);
    expect(toBlob.mock.calls[0][1]).toBe("image/jpeg");
    expect(close).toHaveBeenCalled();
  });
});
