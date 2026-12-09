import clsx from "clsx";
import { Check } from "lucide-react";
import type { Stage } from "@/lib/client/analyze";

const STEPS = ["글자 읽기", "할 일 찾기", "근거 확인"] as const;
const STATUS = { done: "완료", active: "진행 중", todo: "대기" } as const;

/** 지금 하고 있는 단계의 번호. 텍스트는 글자 읽기를 건너뛴다 (FR-13) */
function activeIndex(stage: Stage, textInput: boolean): number {
  if (stage === "verify") return 2;
  if (stage === "extract") return 1;
  return textInput ? 1 : 0;
}

export function StageSteps({ stage, textInput }: { stage: Stage; textInput: boolean }) {
  const active = activeIndex(stage, textInput);
  return (
    <ol aria-label="진행 단계" className="flex items-center justify-center gap-2 sm:gap-3">
      {STEPS.map((label, i) => {
        const state = i < active ? "done" : i === active ? "active" : "todo";
        return (
          <li
            key={label}
            data-state={state}
            aria-current={state === "active" ? "step" : undefined}
            className="flex items-center gap-2 sm:gap-3"
          >
            <span className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={clsx(
                  "grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] text-[12px] font-bold",
                  state === "done" && "border-ink bg-ink text-lime",
                  state === "active" && "border-ink bg-lime-s text-ink",
                  state === "todo" && "border-line-2 text-muted",
                )}
              >
                {state === "done" ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className={clsx("text-[13px] font-semibold", state === "todo" ? "text-muted" : "text-ink")}>
                {label}
              </span>
              <span className="sr-only">{STATUS[state]}</span>
            </span>
            {i < STEPS.length - 1 && <span aria-hidden="true" className="h-px w-3 bg-line-2 sm:w-6" />}
          </li>
        );
      })}
    </ol>
  );
}
