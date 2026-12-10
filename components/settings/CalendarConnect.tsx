"use client";

// 구글 캘린더 자동 동기화 (FR-30): 연결·상태·알림·해제. 비로그인은 requireLogin
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Dialog } from "@/components/home/Dialog";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { REMINDER_KEYS, type ReminderKey } from "@/lib/calendar/gcal";
import { ADMIN_NOTICE, connectResultMessage, syncStatusText, TRIAL_NOTICE, type SyncState } from "@/lib/calendar/syncStatus";
import { setCalendarConnected, syncCalendarNow } from "@/lib/client/calendarSync";

interface Status {
  available: boolean;
  /** 서버에 없는 설정의 이름(값은 아님). available이 false일 때만 채워진다 */
  missing?: string[];
  connected: boolean;
  state: SyncState;
  lastSyncedAt: string | null;
  count: number;
  reminders: ReminderKey[];
}

const REMINDER_LABEL: Record<ReminderKey, string> = { "30m": "마감 30분 전", "1d": "마감 하루 전" };
const linkClass = `inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-semibold whitespace-nowrap text-white hover:bg-ink-2 ${focusRing}`;

export function CalendarConnect() {
  const { user, requireLogin } = useAuth();
  const userId = user?.id ?? null;
  const [status, setStatus] = useState<Status | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleteCalendar, setDeleteCalendar] = useState(false);
  const handled = useRef(false);

  const load = useCallback(async (): Promise<Status | null> => {
    try {
      const response = await fetch("/api/calendar/status");
      if (!response.ok) return null;
      const next = (await response.json()) as Status;
      setStatus(next);
      setCalendarConnected(next.connected);
      return next;
    } catch {
      return null;
    }
  }, []);

  const sync = useCallback(async () => {
    setBusy(true);
    const result = await syncCalendarNow();
    if (result.status === "not_connected") setCalendarConnected(false);
    if (result.status === "unavailable") setMessage({ text: ADMIN_NOTICE, tone: "warn" });
    await load();
    setBusy(false);
  }, [load]);

  useEffect(() => {
    if (!userId || handled.current) return;
    handled.current = true;
    const params = new URLSearchParams(window.location.search);
    const result = connectResultMessage(params.get("calendar"));
    if (params.has("calendar")) {
      params.delete("calendar");
      const rest = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    }
    void (async () => {
      const first = await load();
      if (result) setMessage(result);
      // 방금 연결했거나 지난 동기화가 실패했으면 이 화면을 연 김에 바로 따라잡는다
      if (first?.available && first.connected && (result?.tone === "ok" || first.state === "error" || first.state === "idle")) await sync();
    })();
  }, [userId, load, sync]);

  async function changeReminders(key: ReminderKey, on: boolean) {
    if (!status) return;
    const next = REMINDER_KEYS.filter((k) => (k === key ? on : status.reminders.includes(k)));
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/calendar/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reminders: next }),
      });
      if (!response.ok) throw new Error();
    } catch {
      setMessage({ text: "알림을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요", tone: "warn" });
    }
    await load();
    setBusy(false);
  }

  async function disconnect() {
    setBusy(true);
    try {
      const response = await fetch("/api/calendar/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deleteCalendar }),
      });
      if (!response.ok) throw new Error();
      const body = (await response.json()) as { calendarDeleted?: boolean };
      setCalendarConnected(false);
      setConfirming(false);
      setMessage({
        text: deleteCalendar && !body.calendarDeleted ? "연결을 해제했어요. 전용 캘린더는 구글에서 직접 지워 주세요" : "연결을 해제했어요",
        tone: "ok",
      });
    } catch {
      setMessage({ text: "연결을 해제하지 못했어요. 잠시 후 다시 시도해 주세요", tone: "warn" });
    }
    await load();
    setBusy(false);
  }

  const needsReconnect = status?.connected && status.state === "reconnect";

  return (
    <section aria-labelledby="gcal-title" className="space-y-3">
      <h2 id="gcal-title" className="text-[18px] font-bold">
        구글 캘린더 자동 동기화
      </h2>
      <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <p className="text-[15px] break-keep text-ink-2">
          저장한 마감이 구글 캘린더의 전용 캘린더 &lsquo;그래서 뭐 해?&rsquo;에 자동으로 들어가고, 바꾸면 같이 바뀌어요. 이
          앱이 만든 캘린더만 볼 수 있어요.
        </p>
        <p className="text-[13px] break-keep text-muted">{TRIAL_NOTICE}</p>

        {!user && <Button onClick={() => requireLogin("구글 캘린더 연결은 로그인하면 쓸 수 있어요")}>로그인하고 연결하기</Button>}
        {user && status && !status.available && (
          <div role="note" data-testid="gcal-admin-notice" className="space-y-1 rounded-lg bg-canvas px-3 py-2">
            <p className="text-[14px] font-semibold break-keep">{ADMIN_NOTICE}</p>
            {status.missing && status.missing.length > 0 && (
              <p className="text-[13px] break-all text-muted">빠진 설정: {status.missing.join(", ")}</p>
            )}
          </div>
        )}
        {user && status?.available && !status.connected && (
          <a href="/api/calendar/connect" className={linkClass}>
            구글 캘린더 연결
          </a>
        )}

        {user && status?.connected && (
          <>
            <p className="text-[15px] font-semibold">연결됨</p>
            <p data-testid="gcal-status" className="text-[14px] break-keep text-ink-2">
              {syncStatusText(status, new Date())}
            </p>
            {needsReconnect && (
              <a href="/api/calendar/connect" className={linkClass}>
                다시 연결
              </a>
            )}
            <fieldset className="space-y-1" disabled={busy}>
              <legend className="text-[13px] text-muted">알림</legend>
              {REMINDER_KEYS.map((key) => (
                <label key={key} className="flex items-center gap-2 text-[15px]">
                  <input
                    type="checkbox"
                    checked={status.reminders.includes(key)}
                    onChange={(event) => void changeReminders(key, event.target.checked)}
                    className={`size-4 ${focusRing}`}
                  />
                  {REMINDER_LABEL[key]}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="line" onClick={() => void sync()} disabled={busy}>
                {busy ? "맞추는 중이에요" : "지금 동기화"}
              </Button>
              <Button
                size="sm"
                variant="line"
                onClick={() => {
                  setDeleteCalendar(false);
                  setConfirming(true);
                }}
                disabled={busy}
              >
                연결 해제
              </Button>
            </div>
          </>
        )}

        {message && (
          <p role="status" className={`text-[14px] font-semibold break-keep ${message.tone === "warn" ? "text-deadline-t" : ""}`}>
            {message.text}
          </p>
        )}
      </div>

      {confirming && (
        <Dialog title="연결을 해제할까요?" onClose={() => !busy && setConfirming(false)}>
          <p className="mt-2 text-[15px] break-keep text-ink-2">
            앞으로는 구글 캘린더가 바뀌지 않아요. 이미 들어간 일정은 그대로 남아요.
          </p>
          <label className="mt-3 flex items-center gap-2 text-[15px]">
            <input
              type="checkbox"
              checked={deleteCalendar}
              onChange={(event) => setDeleteCalendar(event.target.checked)}
              className={`size-4 ${focusRing}`}
            />
            전용 캘린더와 일정도 지우기
          </label>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="line" onClick={() => setConfirming(false)} disabled={busy}>
              취소
            </Button>
            <Button onClick={() => void disconnect()} disabled={busy}>
              {busy ? "해제하는 중이에요" : "연결 해제"}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
