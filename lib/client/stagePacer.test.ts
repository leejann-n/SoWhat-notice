import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Stage } from "./analyze";
import { createStagePacer } from "./stagePacer";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(options: { textInput: boolean; reduced?: boolean }) {
  const shown: Stage[] = [];
  const pacer = createStagePacer({ ...options, onChange: (s) => shown.push(s) });
  let finished = false;
  const finish = () => {
    void pacer.finish().then(() => (finished = true));
  };
  return { pacer, shown, finish, isFinished: () => finished };
}

describe("createStagePacer (FR-13: 각 단계 최소 0.4초)", () => {
  it("이미지: 이벤트가 한꺼번에 와도 단계를 0.4초씩 차례로 보여 준 뒤 끝낸다", async () => {
    const t = setup({ textInput: false });
    t.pacer.push("read");
    t.pacer.push("extract");
    t.pacer.push("verify");
    t.finish();
    expect(t.shown).toEqual([]); // 처음 단계(read)는 이미 보이는 중
    await vi.advanceTimersByTimeAsync(399);
    expect(t.shown).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.shown).toEqual(["extract"]);
    await vi.advanceTimersByTimeAsync(400);
    expect(t.shown).toEqual(["extract", "verify"]);
    expect(t.isFinished()).toBe(false);
    await vi.advanceTimersByTimeAsync(399);
    expect(t.isFinished()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.isFinished()).toBe(true);
  });

  it("텍스트: 글자 읽기는 건너뛰어 '할 일 찾기'(0.4초) → '근거 확인'(0.4초)", async () => {
    const t = setup({ textInput: true });
    t.pacer.push("read");
    t.pacer.push("extract");
    t.pacer.push("verify");
    t.finish();
    await vi.advanceTimersByTimeAsync(400);
    expect(t.shown).toEqual(["verify"]);
    await vi.advanceTimersByTimeAsync(399);
    expect(t.isFinished()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.isFinished()).toBe(true);
  });

  it("이벤트가 천천히 오면 기다리지 않고 바로 보여 준다", async () => {
    const t = setup({ textInput: false });
    t.pacer.push("read");
    await vi.advanceTimersByTimeAsync(3000);
    t.pacer.push("extract");
    expect(t.shown).toEqual(["extract"]);
    await vi.advanceTimersByTimeAsync(5000);
    t.pacer.push("verify");
    expect(t.shown).toEqual(["extract", "verify"]);
    t.finish();
    await vi.advanceTimersByTimeAsync(400);
    expect(t.isFinished()).toBe(true);
  });

  it("완료가 마지막 단계 직후 오면 그 단계도 0.4초는 보인다", async () => {
    const t = setup({ textInput: true });
    await vi.advanceTimersByTimeAsync(10_000);
    t.pacer.push("verify");
    t.finish();
    expect(t.isFinished()).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(t.isFinished()).toBe(true);
  });

  it("동작 줄이기: 기다리지 않고 바로 끝낸다", async () => {
    const t = setup({ textInput: false, reduced: true });
    t.pacer.push("verify");
    t.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.shown).toEqual(["verify"]);
    expect(t.isFinished()).toBe(true);
  });

  it("stop() 하면 더는 알리지 않고 끝내기도 멈춘다", async () => {
    const t = setup({ textInput: false });
    t.pacer.push("verify");
    t.finish();
    t.pacer.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(t.shown).toEqual([]);
    expect(t.isFinished()).toBe(false);
  });
});
