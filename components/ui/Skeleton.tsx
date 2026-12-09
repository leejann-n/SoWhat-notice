import clsx from "clsx";

/** 불러오는 중 자리 표시. 장식이라 보조기기에서는 숨긴다 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={clsx("animate-pulse rounded-md bg-line", className)} />;
}
