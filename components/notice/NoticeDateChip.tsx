import { formatMonthDay, todayInSeoul } from "@/lib/core/dates";

interface NoticeDateChipProps {
  value: string;
  onChange: (date: string) => void;
  /** "비우면 오늘로" 기준. 기본은 서울 오늘 */
  today?: string;
}

/** "📅 12/9(수) 기준" 칩. 누르면 날짜 선택기가 열리고, 비우면 오늘로 돌아간다 (FR-04) */
export function NoticeDateChip({ value, onChange, today = todayInSeoul() }: NoticeDateChipProps) {
  return (
    <label className="relative inline-flex h-9 cursor-pointer items-center rounded-full border border-line-2 bg-surface px-3.5 text-[14px] font-semibold text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
      <span suppressHydrationWarning>📅 {formatMonthDay(value)} 기준</span>
      <input
        type="date"
        aria-label="공지 날짜"
        value={value}
        onChange={(event) => onChange(event.target.value || today)}
        onClick={(event) => event.currentTarget.showPicker?.()}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}
