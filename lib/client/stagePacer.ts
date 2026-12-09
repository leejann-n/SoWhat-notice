// FR-13: 서버 이벤트가 몰려 와도 각 단계를 최소 minMs씩 차례로 보여 준다.
import type { Stage } from "./analyze";

export interface StagePacerOptions {
  /** 텍스트 입력은 글자 읽기 단계가 없다 */
  textInput: boolean;
  /** 동작 줄이기: 기다리지 않는다 */
  reduced?: boolean;
  minMs?: number;
  onChange: (stage: Stage) => void;
}

export interface StagePacer {
  /** 서버가 알려 준 단계 */
  push: (stage: Stage) => void;
  /** 남은 단계를 다 보여 준 뒤(마지막 단계도 minMs) 풀린다 */
  finish: () => Promise<void>;
  stop: () => void;
}

export function createStagePacer({ textInput, reduced = false, minMs = 400, onChange }: StagePacerOptions): StagePacer {
  const sequence: Stage[] = textInput ? ["extract", "verify"] : ["read", "extract", "verify"];
  let shown = 0;
  let target = 0;
  let shownAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finishing: (() => void) | null = null;
  let stopped = false;

  function settle() {
    clearTimeout(timer);
    if (stopped) return;
    const wait = reduced ? 0 : minMs - (Date.now() - shownAt);
    if (shown < target) {
      if (wait > 0) {
        timer = setTimeout(settle, wait);
        return;
      }
      shown = reduced ? target : shown + 1;
      shownAt = Date.now();
      onChange(sequence[shown]);
      settle();
    } else if (finishing) {
      if (wait > 0) timer = setTimeout(settle, wait);
      else finishing();
    }
  }

  return {
    push(stage) {
      target = Math.max(target, Math.max(0, sequence.indexOf(stage)));
      settle();
    },
    finish() {
      return new Promise<void>((resolve) => {
        finishing = resolve;
        target = sequence.length - 1;
        settle();
      });
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
