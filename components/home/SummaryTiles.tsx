import clsx from "clsx";
import { Ring, Tile } from "@/components/ui";
import { formatMonthDay } from "@/lib/core/dates";
import { todayTileLines, type HomeSummary } from "@/lib/core/home";

const DAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];
const BAR_MAX_PX = 40;

const plainTile = "rounded-[10px] border border-line bg-surface p-4 shadow-[0_3px_10px_rgba(0,0,0,0.04)]";

/** 이번 주(월~일) 요일별 막대. 마감이 있는 날은 라임, 오늘은 굵게 */
function WeekTile({ week }: { week: HomeSummary["week"] }) {
  const peak = Math.max(1, ...week.days.map((d) => d.count));
  return (
    <div role="group" aria-label="이번 주 마감" className={plainTile}>
      <p className="text-[13px] text-muted">이번 주 마감</p>
      <p className="mt-1 text-[32px] leading-none font-extrabold tabular-nums">{week.total}</p>
      <ul className="mt-3 flex items-end justify-between gap-1.5" style={{ height: BAR_MAX_PX + 20 }}>
        {week.days.map((day, i) => (
          <li
            key={day.date}
            aria-label={`${formatMonthDay(day.date)} 마감 ${day.count}개${day.isToday ? ", 오늘" : ""}`}
            className="flex flex-1 flex-col items-center justify-end gap-1"
          >
            <span
              aria-hidden="true"
              data-week-bar={day.count > 0 ? "on" : "off"}
              className={clsx("w-full max-w-[18px] rounded-sm", day.count > 0 ? "bg-lime-d" : "bg-line")}
              style={{ height: day.count > 0 ? Math.max(8, (day.count / peak) * BAR_MAX_PX) : 4 }}
            />
            <span
              aria-hidden="true"
              className={clsx("text-[12px]", day.isToday ? "font-extrabold text-ink" : "text-muted")}
            >
              {DAY_LABELS[i]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 오늘 마감(블랙+라임) · 이번 주 마감(요일별 막대) · 완료율(링) (7.1-3) */
export function SummaryTiles({ summary }: { summary: HomeSummary }) {
  const { today, rate } = summary;
  const percent = rate.total === 0 ? 0 : (rate.done / rate.total) * 100;
  return (
    <section aria-label="요약" className="grid gap-3 sm:grid-cols-3">
      <Tile tone="ink" label="오늘 마감" value={String(today.count)} sub={todayTileLines(summary).join("\n")} />
      <WeekTile week={summary.week} />
      <div role="group" aria-label="완료율" className={clsx(plainTile, "flex items-center justify-between gap-3")}>
        <div>
          <p className="text-[13px] text-muted">완료율</p>
          <p className="mt-1 text-[32px] leading-none font-extrabold tabular-nums">
            {rate.done}
            <span className="text-[20px] text-muted"> / {rate.total}</span>
          </p>
          <p aria-hidden="true" className="mt-2 text-[13px] text-ink-2">
            완료 {rate.done} / {rate.total}
          </p>
        </div>
        <Ring value={percent} label="완료율" />
      </div>
    </section>
  );
}
