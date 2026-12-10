"use client";

// 로그인 창 (7.8 · FR-25). 구글이 주 버튼이고 이메일 매직 링크는 보조다 (D42).
import { Mail } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Dialog } from "@/components/home/Dialog";
import { PrivacyLink } from "@/components/PrivacyLink";
import { Button, Mascot } from "@/components/ui";
import { LOGIN_COPY, callbackUrl, isValidEmail } from "@/lib/auth/login";
import { getBrowserClient } from "@/lib/supabase/client";

const LAST_EMAIL_KEY = "sowhat:lastEmail";

interface LoginModalProps {
  onClose: () => void;
  /** 열린 이유(예: 캘린더 동기화를 누름). 있으면 설명 대신 보여 준다 */
  reason?: string;
  /** 위쪽에 보여 줄 안내(예: 링크 만료) */
  notice?: string;
  /** 이메일 입력부터 시작 (링크 만료 후 다시 보내기) */
  startWithEmail?: boolean;
}

function GoogleMark() {
  return (
    <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-white text-[13px] font-extrabold text-ink">
      G
    </span>
  );
}

export function LoginModal({ onClose, reason, notice, startWithEmail = false }: LoginModalProps) {
  const [mode, setMode] = useState<"choose" | "email" | "sent">(startWithEmail ? "email" : "choose");
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(LAST_EMAIL_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === "email") input.current?.focus();
  }, [mode]);

  const next = () => {
    const params = new URLSearchParams(window.location.search);
    params.delete("login");
    const query = params.toString();
    return window.location.pathname + (query ? `?${query}` : "");
  };

  async function google() {
    setBusy(true);
    setError(null);
    // 캘린더 권한은 요청하지 않는다. 기본 범위(email, profile)만 쓴다 (FR-25, D42)
    const { error: failure } = await getBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callbackUrl(window.location.origin, next()) },
    });
    if (failure) {
      setBusy(false);
      setError("구글로 이동하지 못했어요. 잠시 후 다시 시도해 주세요");
    } // 성공하면 구글 화면으로 넘어간다
  }

  async function sendLink(event: React.FormEvent) {
    event.preventDefault();
    if (!isValidEmail(email)) {
      setError("이메일 주소를 확인해 주세요");
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const { error: failure } = await getBrowserClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: callbackUrl(window.location.origin, next()) },
    });
    setBusy(false);
    if (failure) {
      setError(
        failure.status === 429
          ? "메일을 너무 자주 보냈어요. 잠시 뒤에 다시 시도하거나 구글로 계속해 주세요"
          : "메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요",
      );
      return;
    }
    try {
      localStorage.setItem(LAST_EMAIL_KEY, email.trim());
    } catch {
      // 다음에 이메일을 미리 채워 주지 못할 뿐이다
    }
    setMode("sent");
  }

  return (
    <Dialog title={LOGIN_COPY.title} onClose={onClose}>
      <div className="mt-2 flex items-start gap-3">
        <Mascot size={54} />
        <p className="text-[14px] leading-relaxed text-ink-2">{reason ?? LOGIN_COPY.description}</p>
      </div>
      {notice && (
        <p role="status" className="mt-3 rounded-lg bg-lime-s px-3 py-2 text-[14px] font-semibold text-ink">
          {notice}
        </p>
      )}

      {mode === "choose" && (
        <div className="mt-4 flex flex-col gap-2">
          <Button onClick={google} disabled={busy} className="h-12 w-full text-[16px]">
            <GoogleMark />
            {LOGIN_COPY.google}
          </Button>
          <Button variant="line" onClick={() => setMode("email")} disabled={busy} className="w-full">
            <Mail aria-hidden="true" className="size-4" />
            {LOGIN_COPY.email}
          </Button>
          <Button variant="text" onClick={onClose} className="w-full">
            {LOGIN_COPY.guest}
          </Button>
        </div>
      )}

      {mode === "email" && (
        <form onSubmit={sendLink} noValidate className="mt-4 flex flex-col gap-2">
          <label htmlFor="login-email" className="text-[13px] font-semibold text-ink-2">
            이메일
          </label>
          <input
            id="login-email"
            ref={input}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            placeholder="name@example.com"
            className="h-11 rounded-lg border border-line-2 bg-surface px-3 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ink"
          />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "보내는 중이에요" : "로그인 링크 받기"}
          </Button>
          <Button variant="text" onClick={() => { setMode("choose"); setError(null); }} className="w-full">
            다른 방법으로 계속하기
          </Button>
        </form>
      )}

      {mode === "sent" && (
        <div role="status" className="mt-4 flex flex-col gap-2">
          <p className="text-[15px] font-semibold">메일을 보냈어요</p>
          <p className="text-[14px] text-ink-2">
            {email.trim()}로 보낸 링크를 누르면 로그인돼요. 링크는 1시간 동안 쓸 수 있어요. 메일이 안 보이면 스팸함도 확인해 주세요.
          </p>
          <Button variant="line" onClick={() => setMode("email")} className="w-full">
            다시 보내기
          </Button>
          <Button variant="text" onClick={onClose} className="w-full">
            닫기
          </Button>
        </div>
      )}

      {error && (
        <p id={errorId} role="alert" className="mt-3 text-[13px] font-semibold text-deadline-t">
          {error}
        </p>
      )}

      <p className="mt-4 text-center">
        <PrivacyLink newTab />
      </p>
    </Dialog>
  );
}
