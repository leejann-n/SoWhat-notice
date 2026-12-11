// 로그인 풀림 진단 기록의 순수 함수들. 토큰·이메일·사용자 id는 어떤 경로로도 기록에 들어가지 않는다:
// 기록 항목은 아래 허용 목록으로만 만들고, 읽을 때도 같은 모양으로 걸러 낸다.
import { z } from "zod";

export const MAX_ENTRIES = 50;

const eventName = z.string().regex(/^([A-Z_]{1,40}|-)$/);
const buildName = z.string().regex(/^[A-Za-z0-9._-]{1,40}$/);
const codeName = z.string().regex(/^[a-z0-9_-]{1,60}$/);
const iso = z.string().refine((value) => !Number.isNaN(Date.parse(value)));

const refreshSchema = z.object({
  status: z.number().int().nullable(), // null이면 네트워크 오류
  code: codeName,
  secondsBefore: z.number().int().min(0),
});
const prevSchema = z.object({ cookies: z.number().int().min(0), at: iso, build: buildName });

const entrySchema = z.object({
  kind: z.enum(["auth_event", "page_load_cookies_lost"]),
  at: iso,
  event: eventName.optional(),
  hasSession: z.boolean().optional(),
  cookies: z.number().int().min(0),
  build: buildName,
  userInitiated: z.boolean().optional(),
  refresh: refreshSchema.optional(),
  prev: prevSchema.optional(),
});

export type DiagEntry = z.infer<typeof entrySchema>;
export type RefreshInfo = z.infer<typeof refreshSchema>;
export type PrevVisit = z.infer<typeof prevSchema>;

export interface EntryInput {
  kind?: DiagEntry["kind"];
  event?: string;
  hasSession?: boolean;
  cookies: number;
  build: string;
  userInitiated?: boolean;
  refresh?: { status: number | null; code: string; secondsBefore: number };
  prev?: { cookies: number; at: string; build: string };
}

/** 쿠키 헤더 문자열에서 이름이 sb- 로 시작하는 쿠키(조각 포함)의 개수 */
export function countSbCookies(cookieHeader: string): number {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("sb-") && part.includes("=")).length;
}

/** 오류 코드를 기록해도 되는 모양(소문자·숫자·밑줄)만 통과시킨다. 아니면 "-" */
export function safeCode(raw: unknown): string {
  if (typeof raw !== "string") return "-";
  const code = raw.slice(0, 60);
  return codeName.safeParse(code).success && /^[a-z0-9_]+$/.test(code) ? code : "-";
}

const pick = <T>(schema: z.ZodType<T>, value: unknown): T | "-" => {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : "-";
};

export function buildAuthEntry(input: EntryInput, now: Date): DiagEntry {
  const kind = input.kind ?? "auth_event";
  const entry: DiagEntry = {
    kind,
    at: now.toISOString(),
    cookies: Math.max(0, Math.trunc(Number(input.cookies) || 0)),
    build: pick(buildName, input.build),
  };
  if (kind === "auth_event") {
    entry.event = pick(eventName, input.event);
    entry.hasSession = Boolean(input.hasSession);
    if (input.event === "SIGNED_OUT") {
      entry.userInitiated = Boolean(input.userInitiated);
      // 사용자가 누른 로그아웃이 아닐 때만 직전 갱신 결과가 단서가 된다
      if (!entry.userInitiated && input.refresh) {
        const refresh = refreshSchema.safeParse({ ...input.refresh, code: safeCode(input.refresh.code) });
        if (refresh.success) entry.refresh = refresh.data;
      }
    }
  } else if (input.prev) {
    const prev = prevSchema.safeParse(input.prev);
    if (prev.success) entry.prev = prev.data;
  }
  return entry;
}

/** 직전 방문에는 로그인 쿠키가 있었는데 지금은 하나도 없다 */
export function isCookieLoss(prev: PrevVisit | null, cookiesNow: number): boolean {
  return prev !== null && prev.cookies > 0 && cookiesNow === 0;
}

export function appendEntry(list: readonly DiagEntry[], entry: DiagEntry): DiagEntry[] {
  return [...list, entry].slice(-MAX_ENTRIES);
}

export function parseEntries(raw: string | null): DiagEntry[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const entries: DiagEntry[] = [];
  for (const item of data) {
    const parsed = entrySchema.safeParse(item); // 낯선 항목은 zod가 떼어 낸다
    if (parsed.success) entries.push(parsed.data);
  }
  return entries.slice(-MAX_ENTRIES);
}

const seoul = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  hourCycle: "h23",
});
const seoulTime = (isoTime: string) => seoul.format(new Date(isoTime));

export function formatEntry(entry: DiagEntry): string {
  const head = seoulTime(entry.at);
  if (entry.kind === "page_load_cookies_lost") {
    const prev = entry.prev ? ` · 직전 방문 ${seoulTime(entry.prev.at)}에는 쿠키 ${entry.prev.cookies}개, 빌드 ${entry.prev.build}` : "";
    return `${head} 쿠키 사라짐(페이지를 열 때 0개) · 쿠키 ${entry.cookies} · 빌드 ${entry.build}${prev}`;
  }
  let line = `${head} ${entry.event} · 세션 ${entry.hasSession ? "있음" : "없음"} · 쿠키 ${entry.cookies} · 빌드 ${entry.build}`;
  if (entry.event === "SIGNED_OUT") {
    line += entry.userInitiated ? " · 사용자가 누름" : " · 사용자가 누르지 않음";
    if (entry.refresh) line += ` · 직전 갱신 ${entry.refresh.secondsBefore}초 전: ${entry.refresh.status ?? "네트워크 오류"} ${entry.refresh.code}`;
    else if (!entry.userInitiated) line += " · 직전 갱신 기록 없음";
  }
  return line;
}
