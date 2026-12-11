"use client";

// 로그인이 풀린 때를 찾기 위한 진단 기록 보기 (FR-12). 설정 맨 아래의 접힌 영역.
import { useState } from "react";
import { Button } from "@/components/ui";
import { diagText } from "@/lib/client/authDiag";

export function AuthDiagnostics() {
  const [text, setText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNotice("복사했어요");
    } catch {
      setNotice("복사하지 못했어요. 기록을 직접 선택해서 복사해 주세요");
    }
  }

  return (
    <details
      className="rounded-xl border border-line bg-surface p-4"
      onToggle={(event) => {
        if (event.currentTarget.open) {
          setText(diagText()); // 열 때마다 최신 기록을 읽는다
          setNotice(null);
        }
      }}
    >
      <summary className="cursor-pointer text-[14px] font-semibold text-ink-2">진단 기록 보기</summary>
      <div className="mt-3 space-y-3">
        <p className="text-[13px] break-keep text-muted">
          로그인이 풀린 때를 찾으려고 남기는 기록이에요. 이 브라우저에만 최근 50건이 저장되고, 토큰·이메일은 없어요.
        </p>
        {text ? (
          <pre className="max-h-64 overflow-auto rounded-lg border border-line p-3 text-[12px] leading-relaxed whitespace-pre-wrap break-all" tabIndex={0} aria-label="진단 기록">
            {text}
          </pre>
        ) : (
          <p className="text-[14px] text-ink-2">아직 기록이 없어요</p>
        )}
        <div className="flex items-center gap-3">
          <Button variant="line" size="sm" disabled={!text} onClick={() => void copy()}>
            복사
          </Button>
          {notice && (
            <p role="status" className="text-[13px] font-semibold">
              {notice}
            </p>
          )}
        </div>
      </div>
    </details>
  );
}
