import clsx from "clsx";

interface MascotProps {
  /** 너비(px). 높이는 2/3 */
  size?: number;
  /** 좌우로 움직이며 줄 긋기 (분석 중) */
  animate?: boolean;
  /** 있으면 그림으로 읽히고, 없으면 장식이라 숨긴다 */
  title?: string;
  className?: string;
}

/** 쭉이. SVG는 DESIGN.md 5장 그대로 */
export function Mascot({ size = 120, animate = false, title, className }: MascotProps) {
  return (
    <svg
      viewBox="0 0 120 80"
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={Math.round((size * 2) / 3)}
      className={clsx(animate && "animate-mascot", className)}
      {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}
    >
      <path
        className="mascot-trail"
        d="M4 66 Q18 58 34 56"
        stroke="#E9FBA8"
        strokeWidth="11"
        strokeLinecap="round"
        fill="none"
      />
      <g transform="rotate(-30 70 40)">
        <rect x="46" y="21" width="52" height="28" rx="10" fill="#D4F75C" />
        <rect x="90" y="20" width="22" height="30" rx="8" fill="#111111" />
        <rect x="93" y="24" width="4" height="22" rx="2" fill="#3A3A3A" />
        <path d="M47 27 L37 30.5 L37 39.5 L47 43 Z" fill="#111111" />
        <rect x="30" y="31" width="8" height="8" rx="2" fill="#A9D42A" />
        <circle cx="61" cy="32" r="3.2" fill="#111111" />
        <circle cx="75" cy="32" r="3.2" fill="#111111" />
        <circle cx="62" cy="31" r="1" fill="#fff" />
        <circle cx="76" cy="31" r="1" fill="#fff" />
        <path d="M63 38.5 Q68 43 73 38.5" stroke="#111111" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <ellipse cx="56" cy="38" rx="3" ry="1.8" fill="#FFB8B0" />
        <ellipse cx="80" cy="38" rx="3" ry="1.8" fill="#FFB8B0" />
      </g>
    </svg>
  );
}
