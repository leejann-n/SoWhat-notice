// 한 사용자의 마감을 전용 구글 캘린더에 맞춘다 (FR-30). 서버 전용.
// 저장·수정·삭제·완료마다 "바뀐 것"을 따로 기록하지 않고, 지금 데이터와 캘린더를 비교해 차이만 고친다.
// 그래서 실패해도 다음 호출(저장·설정 화면 열기·하루 1번 크론)에서 저절로 따라잡는다.
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CALENDAR_NAME, desiredEvents, parseReminders, planSync, ZONE } from "@/lib/calendar/gcal";
import { decryptToken } from "@/lib/server/crypto";
import { loadNotices } from "@/lib/server/notices";
import {
  createCalendar, deleteEvent, GoogleError, isAuthRevoked, listAppEvents, refreshAccessToken, upsertEvent, type Fetch,
} from "./google";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

/** 구글 일정 id는 소문자 a-v와 숫자만 쓸 수 있다. 사용자·항목에서 항상 같은 값이 나온다 */
export const eventIdFor = (userId: string, itemId: string) => `sv${sha(`${userId}:${itemId}`).slice(0, 40)}`;

export type SyncResult =
  | { status: "not_connected" }
  | { status: "reconnect" }
  | { status: "error"; code: string }
  | { status: "ok"; count: number; created: number; updated: number; removed: number };

export interface SyncDeps {
  admin: SupabaseClient;
  appOrigin: string;
  clientId: string;
  clientSecret: string;
  fetcher?: Fetch;
}

interface LinkRow {
  google_refresh_token: string | null;
  google_calendar_id: string | null;
  reminders: unknown;
}

const CONCURRENCY = 5;
const MAX_PASSES = 3;

async function pool<T>(items: T[], run: (item: T) => Promise<void>): Promise<number> {
  let failed = 0;
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) {
        const item = items[next++];
        try {
          await run(item);
        } catch {
          failed += 1;
        }
      }
    }),
  );
  return failed;
}

async function record(admin: SupabaseClient, userId: string, patch: Record<string, unknown>) {
  await admin.from("calendar_links").update(patch).eq("user_id", userId);
}

export async function syncUser(userId: string, deps: SyncDeps): Promise<SyncResult> {
  const { admin, fetcher } = deps;
  const found = await admin
    .from("calendar_links")
    .select("google_refresh_token, google_calendar_id, reminders")
    .eq("user_id", userId)
    .maybeSingle();
  const link = found.data as LinkRow | null;
  if (found.error || !link?.google_refresh_token) return { status: "not_connected" };

  try {
    const accessToken = await refreshAccessToken(
      decryptToken(link.google_refresh_token),
      { clientId: deps.clientId, clientSecret: deps.clientSecret },
      fetcher,
    );
    let calendarId = link.google_calendar_id;
    let existing: Awaited<ReturnType<typeof listAppEvents>> = [];
    if (calendarId) {
      try {
        existing = await listAppEvents(calendarId, accessToken, fetcher);
      } catch (e) {
        if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) throw e;
        calendarId = null; // 사용자가 구글에서 전용 캘린더를 지웠다. 새로 만든다
      }
    }
    if (!calendarId) {
      calendarId = await createCalendar(CALENDAR_NAME, ZONE, accessToken, fetcher);
      await record(admin, userId, { google_calendar_id: calendarId });
    }

    // 일정을 고치는 동안 사용자가 항목을 또 바꿨거나 다른 동기화가 겹쳐도 낡은 값으로 끝나지 않게,
    // 차이가 없어질 때까지 (최대 MAX_PASSES번) 다시 읽고 맞춘다
    const cal = calendarId;
    let count = 0;
    let created = 0;
    let updated = 0;
    let removed = 0;
    let failed = 0;
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      if (pass > 0) existing = await listAppEvents(cal, accessToken, fetcher);
      const desired = desiredEvents(await loadNotices(admin, userId), {
        reminders: parseReminders(link.reminders),
        appOrigin: deps.appOrigin,
        hash: (text) => sha(text).slice(0, 16),
      }).map((d) => ({ ...d, id: eventIdFor(userId, d.itemId) }));
      const plan = planSync(desired, existing);
      count = desired.length;
      if (plan.create.length + plan.update.length + plan.remove.length === 0) break;
      created += plan.create.length;
      updated += plan.update.length;
      removed += plan.remove.length;
      failed =
        (await pool(plan.create, (d) => upsertEvent(cal, d.id, d.body, "create", accessToken, fetcher))) +
        (await pool(plan.update, (d) => upsertEvent(cal, d.id, d.body, "update", accessToken, fetcher))) +
        (await pool(plan.remove, (id) => deleteEvent(cal, id, accessToken, fetcher)));
      if (failed > 0) break;
    }

    if (failed > 0) {
      await record(admin, userId, { sync_state: "error" });
      return { status: "error", code: "event_write_failed" };
    }
    await record(admin, userId, { sync_state: "ok", last_synced_at: new Date().toISOString(), last_synced_count: count });
    return { status: "ok", count, created, updated, removed };
  } catch (e) {
    if (isAuthRevoked(e)) {
      await record(admin, userId, { sync_state: "reconnect" });
      return { status: "reconnect" };
    }
    await record(admin, userId, { sync_state: "error" }).catch(() => {});
    // 코드에는 상태 번호만 담는다(메시지·토큰·본문은 담지 않는다)
    return { status: "error", code: e instanceof GoogleError ? `google_${e.status}` : "internal" };
  }
}
