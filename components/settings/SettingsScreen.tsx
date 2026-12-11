"use client";

// 설정 (FR-25·27·28·31): 계정, 이 브라우저의 공지 옮기기, 구글 캘린더 연결·구독, 회원 탈퇴
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { migrationMessage } from "@/components/auth/MigratePrompt";
import { Dialog } from "@/components/home/Dialog";
import { TourLink } from "@/components/TourLink";
import { BottomTabBar, TopNav } from "@/components/home/TopNav";
import { Button } from "@/components/ui";
import { CalendarConnect } from "@/components/settings/CalendarConnect";
import { CalendarSubscribe } from "@/components/settings/CalendarSubscribe";
import { focusRing } from "@/components/ui/styles";
import { AuthDiagnostics } from "@/components/settings/AuthDiagnostics";
import { markUserSignOut } from "@/lib/client/authDiag";
import { setFlash } from "@/lib/client/flash";
import { getLocalRepository, getRepository, setActiveUser } from "@/lib/store";
import { migrateGuestNotices } from "@/lib/store/migrate";
import { getBrowserClient } from "@/lib/supabase/client";

const CONFIRM_WORD = "탈퇴";

export function SettingsScreen() {
  const { user, openLogin, signOut } = useAuth();
  const [localCount, setLocalCount] = useState(0);
  const [moving, setMoving] = useState(false);
  const [moveResult, setMoveResult] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getLocalRepository()
      .list()
      .then(({ notices }) => {
        if (!cancelled) setLocalCount(notices.length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function move() {
    setMoving(true);
    const { moved, failed } = await migrateGuestNotices(getLocalRepository(), getRepository());
    setMoveResult(migrationMessage(moved, failed));
    setLocalCount(failed);
    setMoving(false);
  }

  return (
    <>
      <TopNav current="settings" />
      <main id="main-content" className="mx-auto w-full max-w-[640px] space-y-8 px-4 py-6 pb-28 sm:px-6 sm:pb-12">
        <h1 className="text-[24px] font-extrabold">설정</h1>

        <section aria-labelledby="account-title" className="space-y-3">
          <h2 id="account-title" className="text-[18px] font-bold">
            계정
          </h2>
          {user ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
              <div className="min-w-0">
                <p className="text-[13px] text-muted">로그인한 계정</p>
                <p className="truncate text-[15px] font-semibold">{user.email}</p>
              </div>
              <Button variant="line" size="sm" onClick={() => void signOut()}>
                로그아웃
              </Button>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
              <p className="text-[15px] text-ink-2">로그인하지 않았어요. 공지는 이 브라우저에만 저장돼요.</p>
              <Button onClick={() => openLogin()}>로그인</Button>
            </div>
          )}
        </section>

        {user && (localCount > 0 || moveResult) && (
          <section aria-labelledby="move-title" className="space-y-3">
            <h2 id="move-title" className="text-[18px] font-bold">
              이 브라우저의 공지
            </h2>
            <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
              {localCount > 0 && (
                <>
                  <p className="text-[15px] text-ink-2">
                    로그인하기 전에 저장한 공지 {localCount}개가 이 브라우저에 있어요.
                  </p>
                  <Button onClick={() => void move()} disabled={moving}>
                    {moving ? "옮기는 중이에요" : `공지 ${localCount}개를 내 계정으로 옮기기`}
                  </Button>
                </>
              )}
              {moveResult && (
                <p role="status" className="text-[14px] font-semibold">
                  {moveResult}
                </p>
              )}
            </div>
          </section>
        )}

        <CalendarConnect />

        <CalendarSubscribe />

        {user && <DeleteAccount />}

        <AuthDiagnostics />

        <footer className="flex justify-center pt-2">
          <TourLink />
        </footer>
      </main>
      <BottomTabBar current="settings" />
    </>
  );
}

/** [회원 탈퇴] (FR-28): "탈퇴"를 입력해야 실행. 계정·공지·항목·캘린더 연결을 즉시 삭제한다 */
function DeleteAccount() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/account/delete", { method: "POST" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? "탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요");
      setBusy(false);
      return;
    }
    // 계정은 이미 지워졌다. 이 브라우저의 로그인 상태를 정리하고 게스트 화면으로 돌아간다
    markUserSignOut("delete"); // 진단 기록에서 사용자가 한 일로 구분한다
    await getBrowserClient().auth.signOut({ scope: "local" }).catch(() => {});
    setActiveUser(null);
    setFlash("탈퇴했어요. 계정과 공지를 모두 지웠어요");
    router.push("/");
  }

  return (
    <section aria-labelledby="delete-title" className="space-y-3">
      <h2 id="delete-title" className="text-[18px] font-bold">
        회원 탈퇴
      </h2>
      <p className="text-[14px] break-keep text-ink-2">
        탈퇴하면 계정, 저장한 공지와 항목, 캘린더 연결이 바로 삭제되고 되돌릴 수 없어요.
      </p>
      <button
        type="button"
        onClick={() => {
          setWord("");
          setError(null);
          setOpen(true);
        }}
        className={`text-[14px] font-semibold text-deadline-t underline underline-offset-2 ${focusRing}`}
      >
        회원 탈퇴
      </button>
      {open && (
        <Dialog title="정말 탈퇴할까요?" onClose={() => !busy && setOpen(false)}>
          <p className="mt-2 text-[15px] break-keep text-ink-2">
            계정과 공지, 항목, 캘린더 연결이 모두 삭제돼요. 계속하려면 &lsquo;{CONFIRM_WORD}&rsquo;를 입력해 주세요.
          </p>
          <input
            aria-label="확인 문구"
            value={word}
            onChange={(event) => setWord(event.target.value)}
            placeholder={CONFIRM_WORD}
            className={`mt-3 h-10 w-full rounded-lg border border-field px-3 text-[15px] ${focusRing}`}
          />
          {error && (
            <p role="alert" className="mt-2 text-[13px] text-deadline-t">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="line" onClick={() => setOpen(false)} disabled={busy}>
              취소
            </Button>
            <Button disabled={word.trim() !== CONFIRM_WORD || busy} onClick={() => void run()}>
              {busy ? "탈퇴하는 중이에요" : "탈퇴하기"}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
