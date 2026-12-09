// FR-19 D-day 도장
import { daysBetween, dueKey, nowKey, todayInSeoul } from "./dates";

export interface Dday {
  label: string; // "D-DAY" · "지남" · "D-n"
  time?: string; // D-DAY에 함께 보여 줄 시각
  kind: "hot" | "warn" | "gray";
}

export function getDday(due: { date: string; time?: string }, now: Date): Dday {
  if (dueKey(due) < nowKey(now)) return { label: "지남", kind: "hot" };
  const days = daysBetween(todayInSeoul(now), due.date);
  if (days === 0) return { label: "D-DAY", ...(due.time && { time: due.time }), kind: "hot" };
  return { label: `D-${days}`, kind: days <= 3 ? "warn" : "gray" };
}
