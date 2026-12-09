import clsx from "clsx";

export type StampKind = "hot" | "warn" | "gray";

const KIND: Record<StampKind, string> = {
  hot: "bg-ink border-ink text-lime", // D-DAY·지남
  warn: "border-deadline text-deadline-t", // D-1 ~ D-3
  gray: "border-muted text-muted", // D-4 이상
};

interface StampProps {
  kind: StampKind;
  label: string;
  time?: string;
  /** 완료 시 "쾅" 찍히는 효과 */
  pop?: boolean;
}

export function Stamp({ kind, label, time, pop }: StampProps) {
  return (
    <span
      data-kind={kind}
      className={clsx(
        "num inline-flex shrink-0 gap-1 -rotate-7 items-center rounded-md border-[1.5px] px-2 py-0.5 font-bold tabular-nums whitespace-nowrap",
        KIND[kind],
        pop && "animate-stamp",
      )}
    >
      <span>{label}</span>
      {time && (
        <>
          {" "}
          <span>{time}</span>
        </>
      )}
    </span>
  );
}
