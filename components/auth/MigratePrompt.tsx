"use client";

// 로그인 직후 이 브라우저에 공지가 있으면 계정으로 옮길지 묻는다 (FR-27)
import { useEffect, useState } from "react";
import { Dialog } from "@/components/home/Dialog";
import { Button } from "@/components/ui";
import { setFlash } from "@/lib/client/flash";
import { getLocalRepository, getRepository } from "@/lib/store";
import { migrateGuestNotices } from "@/lib/store/migrate";

const LATER_KEY = "sowhat:migrateLater"; // [나중에]를 누른 계정 id. 설정에서 다시 옮길 수 있다

export function migrationDeferredFor(userId: string): boolean {
  try {
    return localStorage.getItem(LATER_KEY) === userId;
  } catch {
    return false;
  }
}

/** 옮기고 나서 알림 문구를 정한다 */
export function migrationMessage(moved: number, failed: number): string {
  if (failed === 0) return `공지 ${moved}개를 내 계정으로 옮겼어요`;
  if (moved === 0) return "옮기지 못했어요. 다시 시도해 주세요";
  return `공지 ${moved}개를 옮겼어요. ${failed}개는 옮기지 못해 이 브라우저에 남아 있어요`;
}

interface Props {
  userId: string;
  /** 옮기기를 끝냈을 때(일부 실패 포함) — 화면을 새로 불러오게 한다 */
  onMigrated: () => void;
}

export function MigratePrompt({ userId, onMigrated }: Props) {
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (migrationDeferredFor(userId)) return;
    let cancelled = false;
    getLocalRepository()
      .list()
      .then(({ notices }) => {
        if (!cancelled) setCount(notices.length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (count === 0) return null;

  const later = () => {
    try {
      localStorage.setItem(LATER_KEY, userId);
    } catch {
      // 기억하지 못하면 다음에 다시 물을 뿐이다
    }
    setCount(0);
  };

  async function move() {
    setBusy(true);
    const { moved, failed } = await migrateGuestNotices(getLocalRepository(), getRepository());
    setFlash(migrationMessage(moved, failed));
    window.dispatchEvent(new Event("sowhat:flash"));
    setBusy(false);
    setCount(failed);
    onMigrated();
  }

  return (
    <Dialog title={`공지 ${count}개를 내 계정으로 옮길까요?`} onClose={later}>
      <p className="mt-2 text-[14px] text-ink-2">이 브라우저에 저장된 공지를 옮기면 다른 기기에서도 볼 수 있어요.</p>
      <div className="mt-4 flex gap-2">
        <Button variant="line" onClick={later} disabled={busy} className="flex-1">
          나중에
        </Button>
        <Button onClick={move} disabled={busy} className="flex-1">
          {busy ? "옮기는 중이에요" : "옮기기"}
        </Button>
      </div>
    </Dialog>
  );
}
