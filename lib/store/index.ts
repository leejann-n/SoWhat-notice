// 화면 코드는 여기서 저장소를 받는다. 로그인 여부에 따라 local(게스트) / supabase(회원)를 고른다 (FR-26).
//
// getRepository()는 항상 같은 "관문" 객체를 돌려주고, 요청이 올 때마다 그 순간의 저장소로 넘긴다.
// 로그인 상태를 처음 알기 전(AuthProvider가 세션을 읽는 동안)에 온 요청은 기다렸다가 맞는 저장소로 보낸다.
// 그래서 화면은 로그인 확인을 기다리지 않고 바로 그려도 되고(서버 렌더·404 상태도 그대로),
// 회원이 잠깐 게스트 저장소를 읽는 일도 없다.
import { requestCalendarSync } from "@/lib/client/calendarSync";
import { getBrowserClient } from "@/lib/supabase/client";
import { createLocalRepository } from "./local";
import type { NoticeRepository } from "./repository";
import { createSupabaseRepository } from "./supabase";
import { createSupabaseDb } from "./supabaseDb";

const local = createLocalRepository();
let member: { userId: string; repository: NoticeRepository } | null = null;

let markReady!: () => void;
let ready = new Promise<void>((resolve) => (markReady = resolve));
const isServer = typeof window === "undefined";

/** 로그인 상태가 정해졌다고 알린다(게스트든 회원이든). 이때까지 저장소 요청은 기다린다 */
export function markAuthReady(): void {
  markReady();
}

/** 로그인 상태가 바뀔 때 AuthProvider가 부른다. null이면 게스트 */
export function setActiveUser(userId: string | null): void {
  if (userId === null) {
    member = null;
  } else if (member?.userId !== userId) {
    member = {
      userId,
      repository: createSupabaseRepository(createSupabaseDb(getBrowserClient(), userId)),
    };
  }
}

/** 테스트용: 로그인 확인 전 상태로 되돌린다 */
export function resetAuthForTests(): void {
  member = null;
  ready = new Promise<void>((resolve) => (markReady = resolve));
}

const current = (): NoticeRepository => member?.repository ?? local;
const afterAuth = async (): Promise<NoticeRepository> => {
  if (!isServer) await ready;
  return current();
};

/** 쓰기가 끝나면 구글 캘린더 동기화를 부탁한다. 연결한 회원이 아니면 요청 함수가 아무 일도 하지 않는다 (FR-30) */
async function changed<T>(write: Promise<T>): Promise<T> {
  const result = await write;
  if (member) requestCalendarSync();
  return result;
}

const gateway: NoticeRepository = {
  list: async () => (await afterAuth()).list(),
  get: async (id) => (await afterAuth()).get(id),
  save: async (notice) => changed((await afterAuth()).save(notice)),
  update: async (id, patch) => changed((await afterAuth()).update(id, patch)),
  remove: async (id) => changed((await afterAuth()).remove(id)),
  updateItem: async (noticeId, itemId, patch) => changed((await afterAuth()).updateItem(noticeId, itemId, patch)),
  clearAll: async () => changed((await afterAuth()).clearAll()),
  acknowledgeRecovery: async () => (await afterAuth()).acknowledgeRecovery(),
  subscribe(callback) {
    let off: (() => void) | undefined;
    let cancelled = false;
    void afterAuth().then((repository) => {
      if (!cancelled) off = repository.subscribe(callback);
    });
    return () => {
      cancelled = true;
      off?.();
    };
  },
};

export function getRepository(): NoticeRepository {
  return gateway;
}

/** 로그인 여부와 상관없이 이 브라우저(게스트) 저장소. 데이터 옮기기(FR-27)에서 쓴다 */
export function getLocalRepository(): NoticeRepository {
  return local;
}

export * from "./repository";
