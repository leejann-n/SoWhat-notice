interface RingProps {
  /** 0~100 */
  value: number;
  label: string;
  size?: number;
}

/** 완료율 링. 숫자를 글자로도 함께 보여 준다 */
export function Ring({ value, label, size = 72 }: RingProps) {
  const percent = Math.round(Math.min(100, Math.max(0, value)));
  const radius = 15.9155; // 둘레가 100이 되는 반지름
  return (
    <div
      role="img"
      aria-label={`${label} ${percent}%`}
      className="relative inline-grid place-items-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 36 36" aria-hidden="true" className="absolute inset-0 -rotate-90">
        <circle cx="18" cy="18" r={radius} fill="none" strokeWidth="3.5" className="stroke-line" />
        {percent > 0 && (
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${percent} 100`}
            className="stroke-lime-d"
          />
        )}
      </svg>
      <span aria-hidden="true" className="num text-ink">
        {percent}%
      </span>
    </div>
  );
}
