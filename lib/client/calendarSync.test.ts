import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestCalendarSync, setCalendarConnected, syncCalendarNow } from "./calendarSync";

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  fetchMock.mockReset().mockResolvedValue(new Response(JSON.stringify({ status: "ok", count: 2 })));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("requestCalendarSync", () => {
  it("연결 표시가 없으면 아무 요청도 보내지 않는다", async () => {
    requestCalendarSync();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("연달아 불러도 한 번만 보낸다", async () => {
    setCalendarConnected(true);
    requestCalendarSync();
    requestCalendarSync();
    requestCalendarSync();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/calendar/sync", { method: "POST" });
  });
  it("연결을 해제하면 다시 보내지 않는다", async () => {
    setCalendarConnected(true);
    setCalendarConnected(false);
    requestCalendarSync();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("요청이 실패해도 예외를 던지지 않는다", async () => {
    setCalendarConnected(true);
    fetchMock.mockRejectedValue(new Error("offline"));
    requestCalendarSync();
    await expect(vi.advanceTimersByTimeAsync(2000)).resolves.not.toThrow();
  });
});

describe("syncCalendarNow", () => {
  it("결과를 돌려주고, 서버·네트워크 오류는 error", async () => {
    expect(await syncCalendarNow()).toEqual({ status: "ok", count: 2 });
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    expect(await syncCalendarNow()).toEqual({ status: "error" });
    fetchMock.mockRejectedValue(new Error("x"));
    expect(await syncCalendarNow()).toEqual({ status: "error" });
  });
});
