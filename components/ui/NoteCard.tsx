import clsx from "clsx";
import { focusRing } from "./styles";
import { ProgressBar } from "./ProgressBar";

interface NoteCardProps {
  title: string;
  done: number;
  total: number;
  meta?: string;
  /** 카드를 기울이는 방향. ±1도 */
  tilt?: 1 | -1;
  onOpen?: () => void;
}

/** 메모지 공지 카드: 라임 테이프, ±1도 기울임, 아래에 진행률 막대 */
export function NoteCard({ title, done, total, meta, tilt = 1, onOpen }: NoteCardProps) {
  return (
    <article
      className={clsx(
        "relative rounded-[10px] border border-line bg-surface p-4 pt-5 shadow-[0_3px_10px_rgba(0,0,0,0.04)]",
        tilt === 1 ? "rotate-1" : "-rotate-1",
      )}
    >
      <span
        data-tape
        aria-hidden="true"
        className="absolute -top-1.5 left-1/2 h-3 w-11 -translate-x-1/2 -rotate-3 bg-[rgba(205,240,70,0.75)]"
      />
      <h3 className="text-[18px] font-bold">
        {onOpen ? (
          <button type="button" onClick={onOpen} className={clsx("rounded-sm text-left", focusRing)}>
            {title}
          </button>
        ) : (
          title
        )}
      </h3>
      {meta && <p className="mt-1 text-[13px] text-muted">{meta}</p>}
      <div className="mt-3 flex items-center gap-3">
        <ProgressBar value={done} max={total} label={`${title} 진행률`} />
        <span className="num shrink-0 text-ink-2">
          {done}/{total}
        </span>
      </div>
    </article>
  );
}
