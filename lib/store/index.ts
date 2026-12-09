// 화면 코드는 여기서 저장소를 받는다. 로그인(STEP 10) 전까지는 항상 local.
import { createLocalRepository } from "./local";
import type { NoticeRepository } from "./repository";

const local = createLocalRepository();

export function getRepository(): NoticeRepository {
  return local;
}

export * from "./repository";
