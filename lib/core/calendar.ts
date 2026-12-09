// FR-21 달력 날짜 계산. 'YYYY-MM-DD' 문자열만 다루고 UTC로 셈하므로 실행 환경의 시간대와 무관하다.
const toDate = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};
const toIso = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  const result = toDate(date);
  result.setUTCDate(result.getUTCDate() + days);
  return toIso(result);
}

/** 월=0 … 일=6 */
function weekdayIndex(date: string): number {
  return (toDate(date).getUTCDay() + 6) % 7;
}

export function startOfWeek(date: string): string {
  return addDays(date, -weekdayIndex(date));
}

export function weekDates(date: string): string[] {
  const start = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** 'YYYY-MM-DD' → 'YYYY-MM' */
export const monthOf = (date: string) => date.slice(0, 7);

export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  const result = new Date(Date.UTC(year, m - 1 + delta, 1));
  return toIso(result).slice(0, 7);
}

/** 그 달이 들어 있는 주들(월요일 시작). 앞뒤 칸은 이웃 달 날짜다 */
export function monthGrid(month: string): string[][] {
  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const weeks: string[][] = [];
  for (let start = startOfWeek(first); start <= last; start = addDays(start, 7)) {
    weeks.push(weekDates(start));
  }
  return weeks;
}
