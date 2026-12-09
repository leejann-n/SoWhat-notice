import clsx from "clsx";
import type { ItemType } from "@/lib/core/types";
import { TYPE_META } from "./styles";

/** 유형은 색과 글자 라벨을 함께 쓴다 (DESIGN.md 1장) */
export function TypeLabel({ type, className }: { type: ItemType; className?: string }) {
  const { label, icon: Icon, text, soft } = TYPE_META[type];
  return (
    <span
      data-type={type}
      className={clsx(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap",
        text,
        soft,
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      <span>{label}</span>
    </span>
  );
}
