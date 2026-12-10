"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { useAuth } from "@/components/auth/AuthProvider";
import { getRepository } from "@/lib/store";
import { Dialog } from "./Dialog";

const CONFIRM_WORD = "지우기";

/** 맨 아래 [모든 데이터 지우기] (FR-28). "지우기"를 입력해야 실행하고, 끝나면 화면을 새로 불러온다 */
export function ClearAll() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [failed, setFailed] = useState(false);

  async function run() {
    try {
      await getRepository().clearAll();
      window.location.reload(); // 같은 탭에는 storage 이벤트가 오지 않아 새로 불러온다
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setWord("");
          setFailed(false);
          setOpen(true);
        }}
        className={`text-[13px] text-muted underline underline-offset-2 hover:text-ink-2 ${focusRing}`}
      >
        모든 데이터 지우기
      </button>
      {open && (
        <Dialog title="모든 데이터를 지울까요?" onClose={() => setOpen(false)}>
          <p className="mt-2 text-[15px] break-keep text-ink-2">
            {user
              ? "내 계정에 저장한 공지가 모두 사라지고 되돌릴 수 없어요(다른 기기에서도 사라져요). 계속하려면"
              : "이 브라우저에 저장한 공지와 설정이 모두 사라지고 되돌릴 수 없어요. 계속하려면"} &lsquo;{CONFIRM_WORD}&rsquo;를
            입력해 주세요.
          </p>
          <input
            aria-label="확인 문구"
            value={word}
            onChange={(event) => setWord(event.target.value)}
            placeholder={CONFIRM_WORD}
            className={`mt-3 h-10 w-full rounded-lg border border-line-2 px-3 text-[15px] ${focusRing}`}
          />
          {failed && (
            <p role="alert" className="mt-2 text-[13px] text-deadline-t">
              지우지 못했어요. 다시 시도해 주세요
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="line" onClick={() => setOpen(false)}>
              취소
            </Button>
            <Button disabled={word.trim() !== CONFIRM_WORD} onClick={() => void run()}>
              지우기
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
