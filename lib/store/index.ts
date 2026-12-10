// 화면 코드는 여기서 저장소를 받는다. 로그인 여부에 따라 local(게스트) / supabase(회원)를 고른다 (FR-26).
import { getBrowserClient } from "@/lib/supabase/client";
import { createLocalRepository } from "./local";
import type { NoticeRepository } from "./repository";
import { createSupabaseRepository } from "./supabase";
import { createSupabaseDb } from "./supabaseDb";

const local = createLocalRepository();
let member: { userId: string; repository: NoticeRepository } | null = null;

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

export function getRepository(): NoticeRepository {
  return member?.repository ?? local;
}

/** 로그인 여부와 상관없이 이 브라우저(게스트) 저장소. 데이터 옮기기(FR-27)에서 쓴다 */
export function getLocalRepository(): NoticeRepository {
  return local;
}

export * from "./repository";
