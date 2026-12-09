import clsx from "clsx";

interface TileProps {
  label: string;
  value: string;
  sub?: string;
  /** ink: "오늘 마감" 타일(검정 바탕 + 라임 숫자) */
  tone?: "plain" | "ink";
}

export function Tile({ label, value, sub, tone = "plain" }: TileProps) {
  const ink = tone === "ink";
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx(
        "rounded-[10px] p-4 shadow-[0_3px_10px_rgba(0,0,0,0.04)]",
        ink ? "bg-ink text-white" : "border border-line bg-surface text-ink",
      )}
    >
      <p className={clsx("text-[13px]", ink ? "text-line-2" : "text-muted")}>{label}</p>
      <p className={clsx("mt-1 text-[32px] leading-none font-extrabold tabular-nums", ink && "text-lime")}>
        {value}
      </p>
      {sub && (
        <p className={clsx("mt-2 text-[13px] whitespace-pre-line", ink ? "text-line-2" : "text-ink-2")}>{sub}</p>
      )}
    </div>
  );
}
