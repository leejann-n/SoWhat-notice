import clsx from "clsx";
import type { ComponentProps } from "react";
import { focusRing } from "./styles";

type Variant = "primary" | "line" | "text";

const VARIANT: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-ink-2", // 버튼 배경에 라임을 쓰지 않는다
  line: "border border-line-2 bg-surface text-ink hover:bg-canvas",
  text: "bg-transparent text-ink-2 hover:text-ink",
};

type Size = "md" | "sm";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: Variant;
  size?: Size;
}

/** 버튼 모양. 누르면 이동하는 링크(<a>)도 같은 모양을 쓰도록 따로 뺐다 */
export function buttonStyles(variant: Variant = "primary", size: Size = "md", className?: string): string {
  return clsx(
    "inline-flex items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-colors",
    size === "md" ? "h-11 px-5 text-[15px]" : "h-8 px-3.5 text-[13px]",
    VARIANT[variant],
    "disabled:cursor-not-allowed disabled:opacity-40",
    focusRing,
    className,
  );
}

/** 알약형 버튼. 아이콘만 있는 버튼에는 aria-label을 꼭 단다 */
export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonStyles(variant, size, className)}
      {...props}
    />
  );
}
