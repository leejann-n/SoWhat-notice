// 로그인 전에 이 브라우저에 저장한 공지를 내 계정으로 옮긴다 (FR-27)
import type { NoticeRepository } from "./repository";

export interface MigrationResult {
  moved: number;
  /** 옮기지 못해 브라우저에 남은 공지 수 */
  failed: number;
}

/**
 * 공지를 하나씩 계정에 저장하고, 저장에 성공한 것만 브라우저에서 지운다.
 * 실패한 공지는 브라우저에 그대로 남아 다시 시도할 수 있다.
 */
export async function migrateGuestNotices(
  local: NoticeRepository,
  member: NoticeRepository,
): Promise<MigrationResult> {
  const { notices } = await local.list();
  let moved = 0;
  let failed = 0;
  for (const notice of notices) {
    try {
      await member.save(notice);
    } catch {
      failed += 1;
      continue;
    }
    await local.remove(notice.id);
    moved += 1;
  }
  return { moved, failed };
}
