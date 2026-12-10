import { describe, expect, it, vi } from "vitest";
import { ATTEMPTS, encodeWithinBudget } from "./budget";

const blobs = (...sizes: number[]) => sizes.map((size) => new Blob([new Uint8Array(size)]));

describe("encodeWithinBudget (D48)", () => {
  it("첫 시도가 예산 안이면 거기서 멈춘다", async () => {
    const encode = vi.fn().mockResolvedValue(blobs(100, 200));
    const out = await encodeWithinBudget(encode, 1000);
    expect(out).toHaveLength(2);
    expect(encode).toHaveBeenCalledTimes(1);
    expect(encode).toHaveBeenCalledWith(ATTEMPTS[0]);
  });

  it("넘으면 더 작게 다시 만들어 예산 안에 든 첫 결과를 쓴다", async () => {
    const encode = vi
      .fn()
      .mockResolvedValueOnce(blobs(600, 600))
      .mockResolvedValueOnce(blobs(500, 400))
      .mockResolvedValue(blobs(1, 1));
    const out = await encodeWithinBudget(encode, 1000);
    expect(out?.map((b) => b.size)).toEqual([500, 400]);
    expect(encode).toHaveBeenCalledTimes(2);
    expect(encode.mock.calls[1][0]).toEqual(ATTEMPTS[1]);
  });

  it("합계가 정확히 예산이면 통과한다", async () => {
    const out = await encodeWithinBudget(async () => blobs(500, 500), 1000);
    expect(out).toHaveLength(2);
  });

  it("가장 작은 시도도 넘으면 null", async () => {
    const encode = vi.fn().mockResolvedValue(blobs(2000));
    expect(await encodeWithinBudget(encode, 1000)).toBeNull();
    expect(encode).toHaveBeenCalledTimes(ATTEMPTS.length);
  });

  it("시도는 점점 작아진다", () => {
    for (let i = 1; i < ATTEMPTS.length; i++) {
      expect(ATTEMPTS[i].side).toBeLessThanOrEqual(ATTEMPTS[i - 1].side);
      expect(ATTEMPTS[i].quality).toBeLessThan(ATTEMPTS[i - 1].quality);
    }
  });
});
