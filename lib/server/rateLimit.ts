// FR-05 호출 제한: IP당 분당 5회·하루 50회. 메모리 기반이라 서버 인스턴스마다 따로 센다.
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export interface RateLimit {
  window: number;
  max: number;
}
export const ANALYZE_LIMITS: RateLimit[] = [
  { window: MINUTE, max: 5 },
  { window: DAY, max: 50 },
];
/** 챗봇은 하루 30회 (FR-36) */
export const CHAT_LIMITS: RateLimit[] = [{ window: DAY, max: 30 }];

/** 통과하면 0, 막히면 다시 시도할 수 있을 때까지의 초 */
export function createRateLimiter(LIMITS: RateLimit[] = ANALYZE_LIMITS) {
  const hits = new Map<string, number[]>();
  let sweptAt = 0;

  return function check(key: string, now: number = Date.now()): number {
    if (now - sweptAt >= DAY) {
      for (const [k, times] of hits) {
        if (times.every((t) => now - t >= DAY)) hits.delete(k);
      }
      sweptAt = now;
    }

    const recent = (hits.get(key) ?? []).filter((t) => now - t < DAY);
    const wait = Math.max(
      0,
      ...LIMITS.map(({ window, max }) => {
        const inside = recent.filter((t) => now - t < window);
        return inside.length < max ? 0 : inside[inside.length - max] + window - now;
      }),
    );
    if (wait === 0) recent.push(now);
    hits.set(key, recent);
    return Math.ceil(wait / 1000);
  };
}
