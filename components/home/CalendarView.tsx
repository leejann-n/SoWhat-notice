"use client";

import clsx from "clsx";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { useMemo, useRef, useState, type TouchEvent } from "react";
import { Button } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { addDays, monthGrid, monthOf, shiftMonth, startOfWeek, weekDates } from "@/lib/core/calendar";
import { getDday } from "@/lib/core/dday";
import { barsOf, dayHeading, deadlinesByDate, type HomeEntry } from "@/lib/core/home";
import { EntryCard, type EntryActions } from "./EntryCard";

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];
const SWIPE_PX = 50;
const PULL_PX = 40;

interface CalendarViewProps extends Pick<EntryActions, "now" | "onToggle" | "onOpen"> {
  /** 필터를 마친 항목 (목록과 같은 필터를 쓴다) */
  entries: HomeEntry[];
  today: string;
  /** 640px 미만: 주 한 줄 + 점(●) */
  compact: boolean;
}

/** 지난 마감(미완료)인지: 목록의 '지남' 도장과 같은 기준 */
function isOverdue({ item }: HomeEntry, now: Date) {
  return !item.done && !!item.due && getDday(item.due, now).label === "지남";
}

function Bar({ entry, overdue }: { entry: HomeEntry; overdue: boolean }) {
  const { item } = entry;
  return (
    <span
      data-bar
      data-done={item.done || undefined}
      data-overdue={overdue || undefined}
      className={clsx(
        "block truncate rounded-[4px] px-1.5 py-0.5 text-left text-[12px] leading-tight font-semibold",
        item.done ? "bg-line text-muted line-through" : "bg-deadline-hl text-ink",
        overdue && "border border-deadline",
      )}
    >
      {overdue && <span className="num mr-1 font-bold text-deadline-t">!</span>}
      {item.due?.time && <span className="num mr-1 text-[11px]">{item.due.time}</span>}
      {item.text}
    </span>
  );
}

function Dots({ list }: { list: HomeEntry[] }) {
  return (
    <span className="flex justify-center gap-0.5" aria-hidden="true">
      {list.slice(0, 3).map(({ item }) => (
        <span
          key={item.id}
          data-dot
          className={clsx("size-1.5 rounded-full", item.done ? "bg-line-2" : "bg-deadline")}
        />
      ))}
    </span>
  );
}

/** 월간 달력 (7.2 · FR-21): 월요일 시작, 칸당 막대 2개, 날짜를 누르면 아래에 그날 마감 목록 */
export function CalendarView({ entries, today, compact, now, onToggle, onOpen }: CalendarViewProps) {
  const [month, setMonth] = useState(() => monthOf(today));
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today));
  const [selected, setSelected] = useState(today);
  const [expanded, setExpanded] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const byDate = useMemo(() => deadlinesByDate(entries), [entries]);
  const weekMode = compact && !expanded;
  const rows = weekMode ? [weekDates(weekStart)] : monthGrid(month);
  const shownMonth = weekMode ? monthOf(addDays(weekStart, 3)) : month;
  const [year, monthNumber] = shownMonth.split("-").map(Number);

  function move(delta: -1 | 1) {
    if (weekMode) setWeekStart((start) => addDays(start, delta * 7));
    else setMonth((m) => shiftMonth(m, delta));
  }
  function goToday() {
    setMonth(monthOf(today));
    setWeekStart(startOfWeek(today));
    setSelected(today);
  }
  function expand() {
    setMonth(monthOf(selected));
    setExpanded(true);
  }
  function collapse() {
    setWeekStart(startOfWeek(selected));
    setExpanded(false);
  }

  // 모바일: 좌우로 쓸면 주·월 이동, 아래로 당기면 월간, 위로 밀면 주간
  function onTouchEnd(event: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!compact || !start) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
    else if (dy >= PULL_PX && !expanded) expand();
    else if (dy <= -PULL_PX && expanded) collapse();
  }

  const dayEntries = byDate.get(selected) ?? [];
  const moveLabel = weekMode ? ["이전 주", "다음 주"] : ["이전 달", "다음 달"];

  return (
    <section aria-label="달력" className="space-y-4">
      <div
        onTouchStart={(event) => (touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY })}
        onTouchEnd={onTouchEnd}
        className="rounded-[10px] border border-line bg-surface p-3 shadow-[0_3px_10px_rgba(0,0,0,0.04)]"
      >
        <div className="mb-2 flex items-center gap-1">
          <button
            type="button"
            aria-label={moveLabel[0]}
            onClick={() => move(-1)}
            className={clsx("grid size-9 place-items-center rounded-full hover:bg-canvas", focusRing)}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <h2 className="min-w-28 text-center text-[18px] font-bold" aria-live="polite">
            {year}년 {monthNumber}월
          </h2>
          <button
            type="button"
            aria-label={moveLabel[1]}
            onClick={() => move(1)}
            className={clsx("grid size-9 place-items-center rounded-full hover:bg-canvas", focusRing)}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
          <Button size="sm" variant="line" className="ml-auto" onClick={goToday}>
            오늘
          </Button>
        </div>

        <div role="grid" aria-label={`${year}년 ${monthNumber}월`}>
          <div role="row" className="grid grid-cols-7 pb-1 text-center text-[12px] font-semibold text-muted">
            {WEEKDAYS.map((label) => (
              <span key={label} role="columnheader">
                {label}
              </span>
            ))}
          </div>
          {rows.map((week) => (
            <div role="row" key={week[0]} className="grid grid-cols-7 border-t border-line">
              {week.map((date) => {
                const list = byDate.get(date) ?? [];
                const { shown, more } = barsOf(list);
                const overdueCount = list.filter((entry) => isOverdue(entry, now)).length;
                const isToday = date === today;
                const isSelected = date === selected;
                const outside = !weekMode && monthOf(date) !== month;
                const day = Number(date.slice(8));
                return (
                  <div role="gridcell" key={date} className="border-l border-line first:border-l-0">
                    <button
                      type="button"
                      data-date={date}
                      aria-pressed={isSelected}
                      aria-label={`${Number(date.slice(5, 7))}월 ${day}일${isToday ? " 오늘" : ""}, 마감 ${list.length}개${overdueCount > 0 ? `, 지남 ${overdueCount}개` : ""}`}
                      onClick={() => setSelected(date)}
                      className={clsx(
                        "flex w-full flex-col gap-1 p-1 text-left",
                        compact ? "h-14 items-center" : "min-h-[104px]",
                        isSelected && "bg-canvas",
                        outside && "opacity-40",
                        focusRing,
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={clsx(
                          "num grid size-6 shrink-0 place-items-center rounded-full",
                          isToday ? "bg-ink text-lime" : "text-ink",
                        )}
                      >
                        {day}
                      </span>
                      {compact ? (
                        <Dots list={list} />
                      ) : (
                        <span className="flex w-full flex-col gap-0.5" aria-hidden="true">
                          {shown.map((entry) => (
                            <Bar key={`${entry.noticeId}:${entry.item.id}`} entry={entry} overdue={isOverdue(entry, now)} />
                          ))}
                          {more > 0 && <span className="num px-1 text-muted">+{more}</span>}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {compact && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={expanded ? collapse : expand}
            className={clsx(
              "mt-2 flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-[13px] font-semibold text-ink-2 hover:bg-canvas",
              focusRing,
            )}
          >
            {expanded ? (
              <ChevronUp aria-hidden="true" className="size-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="size-4" />
            )}
            {expanded ? "접어서 이번 주만 보기" : "펼쳐서 한 달 보기"}
          </button>
        )}
      </div>

      <section aria-label="선택한 날의 마감" className="space-y-2.5">
        <h3 className="text-[16px] font-bold">{dayHeading(selected, today, dayEntries.length)}</h3>
        {dayEntries.length === 0 ? (
          <p className="text-[15px] text-ink-2">이 날은 마감이 없어요</p>
        ) : (
          <ul className="space-y-2.5">
            {dayEntries.map((entry) => (
              <li key={`${entry.noticeId}:${entry.item.id}`} data-item-id={entry.item.id}>
                <EntryCard entry={entry} now={now} onToggle={onToggle} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
