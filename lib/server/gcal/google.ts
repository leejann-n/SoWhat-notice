// 구글 OAuth·Calendar REST 호출 (fetch만 쓴다). 서버 전용. 테스트에서는 fetch를 바꿔 끼운다.
import type { GoogleEventBody } from "@/lib/calendar/gcal";

export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://www.googleapis.com/calendar/v3";

export type Fetch = typeof fetch;

/** status는 HTTP 상태, reason은 구글이 준 오류 코드(invalid_grant, notFound 등) */
export class GoogleError extends Error {
  constructor(
    public status: number,
    public reason: string,
  ) {
    super(`구글 API 오류 ${status} ${reason}`);
  }
}

export const isAuthRevoked = (e: unknown) => e instanceof GoogleError && (e.reason === "invalid_grant" || e.status === 401);

async function fail(res: Response): Promise<never> {
  const body = (await res.json().catch(() => null)) as
    | { error?: string | { errors?: { reason?: string }[]; status?: string } }
    | null;
  const err = body?.error;
  const reason = typeof err === "string" ? err : (err?.errors?.[0]?.reason ?? err?.status ?? "unknown");
  throw new GoogleError(res.status, reason);
}

export function authUrl(p: { clientId: string; redirectUri: string; state: string; loginHint?: string }): string {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: "code",
    scope: CALENDAR_SCOPE,
    access_type: "offline",
    prompt: "consent", // 이미 허용한 적이 있어도 refresh token을 다시 받는다
    state: p.state,
    ...(p.loginHint ? { login_hint: p.loginHint } : {}),
  }).toString();
  return url.toString();
}

interface ClientAuth {
  clientId: string;
  clientSecret: string;
}

async function tokenRequest(params: Record<string, string>, auth: ClientAuth, fetcher: Fetch) {
  const res = await fetcher(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, client_id: auth.clientId, client_secret: auth.clientSecret }),
  });
  if (!res.ok) return fail(res);
  return (await res.json()) as { access_token: string; refresh_token?: string; scope?: string };
}

export function exchangeCode(code: string, redirectUri: string, auth: ClientAuth, fetcher: Fetch = fetch) {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri }, auth, fetcher);
}

export async function refreshAccessToken(refreshToken: string, auth: ClientAuth, fetcher: Fetch = fetch): Promise<string> {
  return (await tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken }, auth, fetcher)).access_token;
}

export async function revokeToken(token: string, fetcher: Fetch = fetch): Promise<void> {
  await fetcher(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => {}); // 끊는 일이 먼저다. 실패해도 계속한다
}

async function call(path: string, accessToken: string, fetcher: Fetch, init: RequestInit = {}): Promise<Response> {
  const res = await fetcher(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", ...init.headers },
  });
  if (!res.ok) return fail(res);
  return res;
}

export async function createCalendar(name: string, timeZone: string, accessToken: string, fetcher: Fetch = fetch): Promise<string> {
  const res = await call("/calendars", accessToken, fetcher, { method: "POST", body: JSON.stringify({ summary: name, timeZone }) });
  return ((await res.json()) as { id: string }).id;
}

/**
 * 이미 만들어 둔 전용 캘린더를 이름으로 찾는다. 새로 만들기 전에 부른다(다른 환경에서 연결했거나 해제했다 다시 연결할 때 중복 방지).
 * `calendar.app.created` 범위가 캘린더 목록 조회를 허용하지 않을 수 있어(403) 실패하면 null이다. 연결을 막지 않는다.
 */
export async function findAppCalendar(name: string, accessToken: string, fetcher: Fetch = fetch): Promise<string | null> {
  try {
    let pageToken: string | undefined;
    do {
      const query = new URLSearchParams({ minAccessRole: "owner", maxResults: "250" });
      if (pageToken) query.set("pageToken", pageToken);
      const res = await call(`/users/me/calendarList?${query}`, accessToken, fetcher);
      const data = (await res.json()) as { items?: { id: string; summary?: string }[]; nextPageToken?: string };
      const found = data.items?.find((c) => c.summary === name);
      if (found) return found.id;
      pageToken = data.nextPageToken;
    } while (pageToken);
    return null;
  } catch {
    return null;
  }
}

export async function deleteCalendar(calendarId: string, accessToken: string, fetcher: Fetch = fetch): Promise<void> {
  try {
    await call(`/calendars/${encodeURIComponent(calendarId)}`, accessToken, fetcher, { method: "DELETE" });
  } catch (e) {
    if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) throw e;
  }
}

export interface ListedEvent {
  id: string;
  fp: string | null;
}

/** 이 앱이 만든 일정(sowhat=1)만 모두 가져온다 */
export async function listAppEvents(calendarId: string, accessToken: string, fetcher: Fetch = fetch): Promise<ListedEvent[]> {
  const out: ListedEvent[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({ privateExtendedProperty: "sowhat=1", maxResults: "250", showDeleted: "false" });
    if (pageToken) query.set("pageToken", pageToken);
    const res = await call(`/calendars/${encodeURIComponent(calendarId)}/events?${query}`, accessToken, fetcher);
    const data = (await res.json()) as {
      items?: { id: string; status?: string; extendedProperties?: { private?: { fp?: string } } }[];
      nextPageToken?: string;
    };
    for (const e of data.items ?? []) {
      if (e.status !== "cancelled") out.push({ id: e.id, fp: e.extendedProperties?.private?.fp ?? null });
    }
    pageToken = data.nextPageToken;
  } while (pageToken);
  return out;
}

const eventsPath = (calendarId: string) => `/calendars/${encodeURIComponent(calendarId)}/events`;

/** 같은 id로 지웠던 일정이 있으면 409가 난다. 그때는 되살리며 덮어쓴다 */
export async function upsertEvent(
  calendarId: string,
  eventId: string,
  body: GoogleEventBody,
  mode: "create" | "update",
  accessToken: string,
  fetcher: Fetch = fetch,
): Promise<void> {
  const put = () =>
    call(`${eventsPath(calendarId)}/${eventId}`, accessToken, fetcher, { method: "PUT", body: JSON.stringify({ ...body, id: eventId }) });
  if (mode === "update") {
    try {
      await put();
    } catch (e) {
      if (e instanceof GoogleError && e.status === 404) {
        await call(eventsPath(calendarId), accessToken, fetcher, { method: "POST", body: JSON.stringify({ ...body, id: eventId }) });
        return;
      }
      throw e;
    }
    return;
  }
  try {
    await call(eventsPath(calendarId), accessToken, fetcher, { method: "POST", body: JSON.stringify({ ...body, id: eventId }) });
  } catch (e) {
    if (e instanceof GoogleError && e.status === 409) {
      await put();
      return;
    }
    throw e;
  }
}

export async function deleteEvent(calendarId: string, eventId: string, accessToken: string, fetcher: Fetch = fetch): Promise<void> {
  try {
    await call(`${eventsPath(calendarId)}/${eventId}`, accessToken, fetcher, { method: "DELETE" });
  } catch (e) {
    if (!(e instanceof GoogleError && (e.status === 404 || e.status === 410))) throw e;
  }
}
