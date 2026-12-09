// 공통 컴포넌트가 함께 쓰는 스타일 조각
import { AlertTriangle, Ban, Calendar, CheckSquare, type LucideIcon } from "lucide-react";
import type { ItemType } from "@/lib/core/types";

/** 키보드 포커스 표시. 모든 누를 수 있는 요소에 붙인다 */
export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** 유형별 글자 라벨·아이콘·색. 클래스는 Tailwind가 찾을 수 있게 통째로 적는다 */
export const TYPE_META: Record<
  ItemType,
  { label: string; icon: LucideIcon; text: string; soft: string; line: string; hl: string }
> = {
  deadline: {
    label: "마감",
    icon: Calendar,
    text: "text-deadline-t",
    soft: "bg-deadline-s",
    line: "border-l-deadline",
    hl: "var(--color-deadline-hl)",
  },
  todo: {
    label: "할 일",
    icon: CheckSquare,
    text: "text-todo-t",
    soft: "bg-todo-s",
    line: "border-l-todo",
    hl: "var(--color-todo-hl)",
  },
  risk: {
    label: "놓치면",
    icon: AlertTriangle,
    text: "text-risk-t",
    soft: "bg-risk-s",
    line: "border-l-risk",
    hl: "var(--color-risk-hl)",
  },
  dont: {
    label: "금지",
    icon: Ban,
    text: "text-dont-t",
    soft: "bg-dont-s",
    line: "border-l-dont",
    hl: "var(--color-dont-hl)",
  },
};
