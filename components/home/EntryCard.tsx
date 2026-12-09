"use client";

import { ItemCard } from "@/components/ui";
import type { HomeEntry } from "@/lib/core/home";

export interface EntryActions {
  now: Date;
  onToggle: (entry: HomeEntry) => void;
  onOpen: (entry: HomeEntry) => void;
  /** 없으면 ✎·✕를 그리지 않는다(좁은 화면은 메모 시트에서, D38) */
  onEdit?: (entry: HomeEntry) => void;
  onDelete?: (entry: HomeEntry) => void;
}

/** 통합 목록·달력 날짜 목록의 카드. 유형 라벨을 보이고, 보충 설명 뒤에 출처 공지 제목을 붙인다 (FR-18) */
export function EntryCard({ entry, now, onToggle, onOpen, onEdit, onDelete }: EntryActions & { entry: HomeEntry }) {
  const { item, noticeTitle } = entry;
  const detail = [item.detail, noticeTitle.trim() || "제목 없는 공지"].filter(Boolean).join(" · ");
  return (
    <ItemCard
      item={{ ...item, detail }}
      now={now}
      onToggle={() => onToggle(entry)}
      onOpen={() => onOpen(entry)}
      onEdit={onEdit && (() => onEdit(entry))}
      onDelete={onDelete && (() => onDelete(entry))}
    />
  );
}
