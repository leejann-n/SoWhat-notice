// 크론 실행 기록 (FR-30). 서버 전용. 기록이 실패해도 동기화는 멈추지 않는다.
// 토큰·비밀 값·사용자 id·오류 메시지는 남기지 않고, 짧은 코드와 숫자만 남긴다.
import type { SupabaseClient } from "@supabase/supabase-js";

export type CronOutcome = "running" | "ok" | "partial" | "list_failed" | "not_configured" | "unauthorized" | "no_secret_configured";

export interface CronRunResult {
  outcome: CronOutcome;
  httpStatus: number;
  usersTotal?: number;
  ok?: number;
  error?: number;
  reconnect?: number;
  left?: number;
  errorCodes?: Record<string, number>;
}

const warn = (what: string, e: unknown) =>
  console.error(`[cron] 실행 기록 ${what} 실패: ${e instanceof Error ? e.name : "unknown"}`);

function columns(r: CronRunResult) {
  return {
    outcome: r.outcome,
    http_status: r.httpStatus,
    users_total: r.usersTotal ?? 0,
    ok: r.ok ?? 0,
    error: r.error ?? 0,
    reconnect: r.reconnect ?? 0,
    left_over: r.left ?? 0,
    error_codes: r.errorCodes ?? {},
  };
}

/** 시작 행을 먼저 남긴다. 중간에 끊겨도 'running'으로 남아 시작 시각을 알 수 있다. 실패하면 null */
export async function beginCronRun(admin: SupabaseClient, startedAt: Date): Promise<number | null> {
  try {
    const { data, error } = await admin
      .from("cron_runs")
      .insert({ job: "calendar", started_at: startedAt.toISOString(), outcome: "running" })
      .select("id")
      .single();
    if (error) throw new Error(error.code ?? "db");
    return (data as { id: number }).id;
  } catch (e) {
    warn("시작", e);
    return null;
  }
}

export async function finishCronRun(admin: SupabaseClient, id: number | null, result: CronRunResult): Promise<void> {
  if (id === null) return;
  try {
    const { error } = await admin
      .from("cron_runs")
      .update({ ...columns(result), finished_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.code ?? "db");
  } catch (e) {
    warn("마무리", e);
  }
}

/** 시작 없이 한 번에 남긴다(거절처럼 바로 끝나는 경우) */
export async function recordCronRun(admin: SupabaseClient, startedAt: Date, result: CronRunResult): Promise<void> {
  try {
    const { error } = await admin
      .from("cron_runs")
      .insert({ job: "calendar", started_at: startedAt.toISOString(), finished_at: new Date().toISOString(), ...columns(result) });
    if (error) throw new Error(error.code ?? "db");
  } catch (e) {
    warn("저장", e);
  }
}
