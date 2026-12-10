"use client";

// 결과 화면 헤더의 [공유] (FR-32): 로그인 필요 → 처음에는 확인 → 링크 만들어 복사 → 복사·중지
import { Share2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Dialog } from "@/components/home/Dialog";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { daysLeft, isExpired, SHARE_DAYS, SHARE_MESSAGES } from "@/lib/share/rules";

interface ShareMenuProps {
  noticeId: string;
  /** 저장된 공지만 공유할 수 있다(링크는 저장된 내용을 보여 준다) */
  persisted: boolean;
  shareId?: string;
  shareExpiresAt?: string;
  /** 공유를 켜거나 끄면 알린다(끄면 둘 다 undefined) */
  onChange: (share: { shareId?: string; shareExpiresAt?: string }) => void;
}

type Mode = "closed" | "confirm" | "manage";

async function call(path: "/api/share" | "/api/share/stop", noticeId: string) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ noticeId }),
  });
  const body = (await response.json().catch(() => null)) as { message?: string; shareId?: string; expiresAt?: string } | null;
  if (!response.ok) throw new Error(body?.message ?? SHARE_MESSAGES.failed);
  return body ?? {};
}

export function ShareMenu({ noticeId, persisted, shareId: propId, shareExpiresAt: propExpiry, onChange }: ShareMenuProps) {
  const { requireLogin } = useAuth();
  const [mode, setMode] = useState<Mode>("closed");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  // 방금 만들거나 멈춘 결과를 바로 쓴다(부모가 값을 내려 주기를 기다리지 않는다)
  const [local, setLocal] = useState<{ shareId?: string; shareExpiresAt?: string } | null>(null);
  const shareId = local ? local.shareId : propId;
  const shareExpiresAt = local ? local.shareExpiresAt : propExpiry;

  const active = Boolean(shareId) && !isExpired(shareExpiresAt, new Date());
  const url = shareId && typeof window !== "undefined" ? `${window.location.origin}/s/${shareId}` : "";

  async function copy(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  function open() {
    setHint(null);
    setMessage(null);
    if (!requireLogin("공유하려면 로그인이 필요해요")) return;
    if (!persisted) {
      setHint(SHARE_MESSAGES.saveFirst);
      return;
    }
    setMode(active ? "manage" : "confirm");
  }

  async function create() {
    setBusy(true);
    setMessage(null);
    try {
      const info = await call("/api/share", noticeId);
      setLocal({ shareId: info.shareId, shareExpiresAt: info.expiresAt });
      onChange({ shareId: info.shareId, shareExpiresAt: info.expiresAt });
      const link = `${window.location.origin}/s/${info.shareId}`;
      setMessage(
        (await copy(link))
          ? { text: SHARE_MESSAGES.copied, tone: "ok" }
          : { text: SHARE_MESSAGES.copyFailed, tone: "warn" },
      );
      setMode("manage");
    } catch (failure) {
      setMessage({ text: failure instanceof Error ? failure.message : SHARE_MESSAGES.failed, tone: "warn" });
    }
    setBusy(false);
  }

  async function stop() {
    setBusy(true);
    setMessage(null);
    try {
      await call("/api/share/stop", noticeId);
      setLocal({ shareId: undefined, shareExpiresAt: undefined });
      onChange({ shareId: undefined, shareExpiresAt: undefined });
      setMode("closed");
      setHint(SHARE_MESSAGES.stopped);
    } catch (failure) {
      setMessage({ text: failure instanceof Error ? failure.message : SHARE_MESSAGES.failed, tone: "warn" });
    }
    setBusy(false);
  }

  return (
    <>
      <Button size="sm" variant="line" onClick={open} aria-haspopup="dialog">
        <Share2 aria-hidden="true" className="size-3.5" />
        공유
      </Button>
      {hint && (
        <p role="status" className="basis-full text-[13px] font-semibold text-ink-2">
          {hint}
        </p>
      )}

      {mode === "confirm" && (
        <Dialog title="이 공지를 공유할까요?" onClose={() => !busy && setMode("closed")}>
          <p className="mt-2 text-[15px] break-keep text-ink-2">
            <strong className="text-ink">{SHARE_MESSAGES.confirm}.</strong> 원문과 정리한 카드가 보이고, 읽기만 할 수 있어요.
            내 메모와 완료 표시는 보이지 않아요. 링크는 {SHARE_DAYS}일 뒤에 사라지고, 언제든 공유를 멈출 수 있어요.
          </p>
          {message && (
            <p role="alert" className="mt-2 text-[13px] text-deadline-t">
              {message.text}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="line" onClick={() => setMode("closed")} disabled={busy}>
              취소
            </Button>
            <Button onClick={() => void create()} disabled={busy}>
              {busy ? "만드는 중이에요" : "공유 링크 만들기"}
            </Button>
          </div>
        </Dialog>
      )}

      {mode === "manage" && shareId && (
        <Dialog title="공유 중이에요" onClose={() => !busy && setMode("closed")}>
          <p className="mt-2 text-[15px] break-keep text-ink-2">
            {SHARE_MESSAGES.confirm}.{" "}
            {shareExpiresAt && `${daysLeft(shareExpiresAt, new Date())}일 뒤에 사라져요.`}
          </p>
          <p data-testid="share-url" className="mt-3 rounded-lg bg-canvas px-3 py-2 text-[13px] break-all text-ink-2">
            {url}
          </p>
          {message && (
            <p role="status" className={`mt-2 text-[14px] font-semibold ${message.tone === "warn" ? "text-deadline-t" : ""}`}>
              {message.text}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => void stop()}
              disabled={busy}
              className={`mr-auto text-[14px] font-semibold text-deadline-t underline underline-offset-2 disabled:opacity-40 ${focusRing}`}
            >
              공유 중지
            </button>
            <Button variant="line" onClick={() => setMode("closed")} disabled={busy}>
              닫기
            </Button>
            <Button
              onClick={async () =>
                setMessage((await copy(url)) ? { text: SHARE_MESSAGES.copied, tone: "ok" } : { text: SHARE_MESSAGES.copyFailed, tone: "warn" })
              }
              disabled={busy}
            >
              링크 복사
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
