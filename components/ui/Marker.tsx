import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import type { ItemType } from "@/lib/core/types";
import { TYPE_META } from "./styles";

interface MarkerProps {
  type?: ItemType;
  animate?: boolean;
  children: ReactNode;
}

/** 형광펜 하이라이트. 유형이 없으면 라임 */
export function Marker({ type, animate = true, children }: MarkerProps) {
  const color = type ? TYPE_META[type].hl : "var(--color-lime)";
  return (
    <mark className={clsx("marker", !animate && "marker-static")} style={{ "--mc": color } as CSSProperties}>
      {children}
    </mark>
  );
}
