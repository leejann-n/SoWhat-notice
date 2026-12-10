"use client";

// 캘린더 구독 (FR-31): 개인 구독 주소를 만들고 [애플 캘린더에 추가]·[복사]·[다시 만들기]를 준다
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Dialog } from "@/components/home/Dialog";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { httpsFeedUrl, webcalUrl } from "@/lib/calendar/token";
import { getOrCreateIcsToken, regenerateIcsToken } from "@/lib/store/calendarLink";
import { getBrowserClient } from "@/lib/supabase/client";

export function CalendarSubscribe() {
  const { user, requireLogin } = useAuth();
  const userId = user?.id ?? null;
  const [loaded, setLoaded] = useState<{ userId: string; token: string } | null>(null);
  const token = loaded && loaded.userId === userId ? loaded.token : null;
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getOrCreateIcsToken(getBrowserClient(), userId)
      .then((value) => !cancelled && setLoaded({ userId, token: value }))
      .catch(() => !cancelled && setError("구독 주소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요"));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const origin = typeof window === "undefined" ? "" : window.location.origin;

  async function copy() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(httpsFeedUrl(origin, token));
      setStatus("구독 링크를 복사했어요");
    } catch {
      setStatus("복사하지 못했어요. 주소를 길게 눌러 직접 복사해 주세요");
    }
  }

  async function regenerate() {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      setLoaded({ userId, token: await regenerateIcsToken(getBrowserClient(), userId) });
      setStatus("새 링크를 만들었어요. 이전 링크는 더 이상 쓸 수 없어요");
      setConfirming(false);
    } catch {
      setError("링크를 다시 만들지 못했어요. 잠시 후 다시 시도해 주세요");
    }
    setBusy(false);
  }

  return (
    <section aria-labelledby="subscribe-title" className="space-y-3">
      <h2 id="subscribe-title" className="text-[18px] font-bold">
        캘린더 구독
      </h2>
      <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
        <p className="text-[15px] break-keep text-ink-2">
          아이폰·삼성·아웃룩 캘린더에서 구독하면 마감이 자동으로 들어가요. 캘린더 앱이 정한 주기로 갱신돼서 바로
          반영되지 않을 수 있어요.
        </p>
        {!user && (
          <Button onClick={() => requireLogin("구독 링크는 로그인하면 만들 수 있어요")}>로그인하고 링크 만들기</Button>
        )}
        {user && token && (
          <>
            <p className="rounded-lg bg-canvas px-3 py-2 text-[13px] break-all text-ink-2" data-testid="feed-url">
              {httpsFeedUrl(origin, token)}
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={webcalUrl(origin, token)}
                className={`inline-flex h-8 items-center rounded-full bg-ink px-3.5 text-[13px] font-semibold whitespace-nowrap text-white hover:bg-ink-2 ${focusRing}`}
              >
                애플 캘린더에 추가
              </a>
              <Button size="sm" variant="line" onClick={() => void copy()}>
                구독 링크 복사
              </Button>
              <Button size="sm" variant="line" onClick={() => setConfirming(true)}>
                링크 다시 만들기
              </Button>
            </div>
            <p className="text-[13px] break-keep text-muted">이 주소를 아는 사람은 내 마감을 볼 수 있어요. 다른 사람에게 알려 주지 마세요.</p>
          </>
        )}
        {user && !token && !error && <p className="text-[14px] text-muted">구독 주소를 만드는 중이에요</p>}
        {status && (
          <p role="status" className="text-[14px] font-semibold">
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="text-[13px] text-deadline-t">
            {error}
          </p>
        )}
      </div>
      {confirming && (
        <Dialog title="링크를 다시 만들까요?" onClose={() => !busy && setConfirming(false)}>
          <p className="mt-2 text-[15px] break-keep text-ink-2">
            이전 링크로 구독한 캘린더는 더 이상 갱신되지 않아요. 새 링크로 다시 구독해야 해요.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="line" onClick={() => setConfirming(false)} disabled={busy}>
              취소
            </Button>
            <Button onClick={() => void regenerate()} disabled={busy}>
              {busy ? "만드는 중이에요" : "다시 만들기"}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
