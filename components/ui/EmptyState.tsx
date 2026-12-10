import type { ReactNode } from "react";
import { Mascot } from "./Mascot";

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  /** 페이지의 첫 제목이면 h1 (기본 h2) */
  as?: "h1" | "h2";
}

export function EmptyState({ title, description, action, as: Heading = "h2" }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <Mascot size={140} />
      <Heading className="text-[18px] font-bold break-keep">{title}</Heading>
      {description && <p className="text-[15px] text-ink-2">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
