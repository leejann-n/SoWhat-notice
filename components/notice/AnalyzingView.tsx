"use client";

import { useEffect, useState } from "react";
import { Button, Mascot, Skeleton } from "@/components/ui";
import type { Stage } from "@/lib/client/analyze";
import { StageSteps } from "./StageSteps";

const SLOW_MS = 20_000;
const CURRENT: Record<Stage, string> = { read: "글자 읽기", extract: "할 일 찾기", verify: "근거 확인" };

interface AnalyzingViewProps {
  stage: Stage;
  textInput: boolean;
  onCancel: () => void;
}

/** 분석 중 (7.4 · FR-13): 쭉이가 줄을 긋고, 단계가 바뀌고, 결과 모양의 스켈레톤이 보인다 */
export function AnalyzingView({ stage, textInput, onCancel }: AnalyzingViewProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);

  // 텍스트는 글자 읽기를 건너뛰므로 처음부터 '할 일 찾기'로 알린다
  const current = stage === "read" && textInput ? "extract" : stage;

  return (
    <section aria-busy="true" className="flex flex-col items-center gap-5 py-6 text-center">
      <Mascot size={160} animate />
      <div role="status" aria-live="polite" className="space-y-1">
        <h2 className="text-[18px] font-bold">쭉이가 중요한 곳에 줄 치는 중…</h2>
        <p className="text-[13px] text-ink-2">{CURRENT[current]}</p>
        {slow && <p className="text-[13px] font-semibold text-risk-t">조금 오래 걸리고 있어요</p>}
      </div>
      <StageSteps stage={stage} textInput={textInput} />
      <ul aria-hidden="true" className="w-full max-w-[520px] space-y-3 text-left">
        {[0, 1, 2].map((i) => (
          <li key={i} className="space-y-2 rounded-[10px] border border-line border-l-4 bg-surface p-3.5">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </li>
        ))}
      </ul>
      <Button variant="line" onClick={onCancel}>
        취소
      </Button>
    </section>
  );
}
