import clsx from "clsx";
import type { ComponentProps, CSSProperties } from "react";
import type { ItemType } from "@/lib/core/types";
import { TYPE_META } from "./styles";

interface MarkerProps extends ComponentProps<"mark"> {
  type?: ItemType;
  animate?: boolean;
}

/** 형광펜 하이라이트. 유형이 없으면 라임 */
export function Marker({ type, animate = true, className, style, children, ...rest }: MarkerProps) {
  const color = type ? TYPE_META[type].hl : "var(--color-lime)";
  return (
    <mark
      {...rest}
      className={clsx("marker", !animate && "marker-static", className)}
      style={{ ...style, "--mc": color } as CSSProperties}
    >
      {children}
    </mark>
  );
}
