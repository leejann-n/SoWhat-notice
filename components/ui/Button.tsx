import clsx from "clsx";
import type { ButtonHTMLAttributes } from "react";
import { focusRing } from "./styles";

type Variant = "primary" | "line" | "text";

const VARIANT: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-ink-2", // 버튼 배경에 라임을 쓰지 않는다
  line: "border border-line-2 bg-surface text-ink hover:bg-canvas",
  text: "bg-transparent text-ink-2 hover:text-ink",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "md" | "sm";
}

/** 알약형 버튼. 아이콘만 있는 버튼에는 aria-label을 꼭 단다 */
export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        "inline-flex items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-colors",
        size === "md" ? "h-11 px-5 text-[15px]" : "h-8 px-3.5 text-[13px]",
        VARIANT[variant],
        "disabled:cursor-not-allowed disabled:opacity-40",
        focusRing,
        className,
      )}
      {...props}
    />
  );
}
