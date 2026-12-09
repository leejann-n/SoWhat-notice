// 게스트 저장소: localStorage (FR-24·28, PRD 11장 "저장 규칙")
import { z } from "zod";
import type { Notice } from "@/lib/core/types";
import {
  NoticeLimitError,
  NotFoundError,
  StorageQuotaError,
  type NoticeRepository,
} from "./repository";
import { noticeSchema } from "./schema";

const PREFIX = "sowhat:";
const NOTICES_KEY = "sowhat:v1:notices";
const PREFS_KEY = "sowhat:v1:prefs";
const BACKUP_KEY = "sowhat:backup";
const MAX_NOTICES = 100;

const noticesSchema = z.array(noticeSchema);

const isQuotaError = (error: unknown) =>
  error instanceof DOMException && error.name === "QuotaExceededError";

function parseJson<T>(raw: string, schema: z.ZodType<T>): T | undefined {
  try {
    return schema.parse(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

function backUp(raw: string) {
  try {
    localStorage.setItem(BACKUP_KEY, raw);
    localStorage.removeItem(NOTICES_KEY);
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    // 두 벌을 둘 공간이 없으면 원본을 먼저 비운다
    localStorage.removeItem(NOTICES_KEY);
    localStorage.removeItem(BACKUP_KEY);
    localStorage.setItem(BACKUP_KEY, raw);
  }
}

export function createLocalRepository(): NoticeRepository {
  let recovered = false;

  function read(): Notice[] {
    const raw = localStorage.getItem(NOTICES_KEY);
    if (raw === null) return [];
    const notices = parseJson(raw, noticesSchema);
    if (notices) return notices;
    backUp(raw);
    recovered = true;
    return [];
  }

  function write(notices: Notice[]) {
    try {
      localStorage.setItem(NOTICES_KEY, JSON.stringify(notices));
    } catch (error) {
      if (isQuotaError(error)) throw new StorageQuotaError({ cause: error });
      throw error;
    }
  }

  // 틀린 값이 저장되면 다음 읽기에서 전체가 백업으로 밀리므로, 쓰기 전에도 검사한다
  function replace(id: string, change: (notice: Notice) => Notice): Notice {
    const notices = read();
    const index = notices.findIndex((n) => n.id === id);
    if (index < 0) throw new NotFoundError();
    const next = noticeSchema.parse(change(notices[index]));
    write(notices.with(index, next));
    return next;
  }

  return {
    async list() {
      const notices = read().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return { notices, recovered };
    },

    async get(id) {
      return read().find((n) => n.id === id) ?? null;
    },

    async save(notice) {
      const valid = noticeSchema.parse(notice);
      const notices = read();
      const others = notices.filter((n) => n.id !== valid.id);
      if (others.length >= MAX_NOTICES) {
        const oldest = others.reduce((a, b) =>
          Date.parse(b.createdAt) < Date.parse(a.createdAt) ? b : a,
        );
        throw new NoticeLimitError(oldest);
      }
      write([...others, valid]);
    },

    async update(id, patch) {
      return replace(id, (notice) => ({
        ...notice,
        updatedAt: new Date().toISOString(),
        ...patch,
        id,
      }));
    },

    async remove(id) {
      const notices = read();
      const rest = notices.filter((n) => n.id !== id);
      if (rest.length !== notices.length) write(rest);
    },

    async updateItem(noticeId, itemId, patch) {
      return replace(noticeId, (notice) => {
        if (!notice.items.some((i) => i.id === itemId)) throw new NotFoundError();
        return {
          ...notice,
          updatedAt: new Date().toISOString(),
          items: notice.items.map((i) => (i.id === itemId ? { ...i, ...patch, id: itemId } : i)),
        };
      });
    },

    async clearAll() {
      Object.keys(localStorage)
        .filter((key) => key.startsWith(PREFIX))
        .forEach((key) => localStorage.removeItem(key));
      recovered = false;
    },

    async acknowledgeRecovery() {
      recovered = false;
    },

    subscribe(callback) {
      const onStorage = (event: StorageEvent) => {
        // key가 null이면 다른 탭에서 전체를 비운 것
        if (event.key === NOTICES_KEY || event.key === null) callback();
      };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    },
  };
}

// 필터·보기 상태 (FR-18·21). 계정과 상관없이 브라우저에만 둔다.
const prefsSchema = z.object({
  types: z.array(z.enum(["deadline", "todo", "risk", "dont"])), // 비어 있으면 전체
  hideDone: z.boolean(),
  view: z.enum(["list", "calendar"]),
});

export type Prefs = z.infer<typeof prefsSchema>;

export function loadPrefs(): Prefs {
  const raw = localStorage.getItem(PREFS_KEY);
  const saved = raw === null ? undefined : parseJson(raw, prefsSchema);
  return saved ?? { types: [], hideDone: false, view: "list" };
}

export function savePrefs(prefs: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (error) {
    // 보기 상태는 저장하지 못해도 화면은 계속 쓸 수 있다
    if (!isQuotaError(error)) throw error;
  }
}
