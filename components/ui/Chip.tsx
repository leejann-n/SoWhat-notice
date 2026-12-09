import clsx from "clsx";
import type { ReactNode } from "react";
import { focusRing } from "./styles";

interface ChipProps {
  children: ReactNode;
  selected?: boolean;
  onClick?: () => void;
}

export function Chip({ children, selected = false, onClick }: ChipProps) {
  const look = clsx(
    "inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[13px] font-semibold whitespace-nowrap",
    selected ? "border-ink bg-ink text-white" : "border-line-2 bg-surface text-ink-2",
  );
  if (!onClick) return <span className={look}>{children}</span>;
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={clsx(look, focusRing)}>
      {children}
    </button>
  );
}
