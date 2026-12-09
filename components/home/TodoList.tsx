"use client";

import type { Draft } from "@/lib/core/items";
import type { HomeEntry } from "@/lib/core/home";
import { ItemEditor } from "@/components/notice/ItemEditor";
import { EntryCard, type EntryActions } from "./EntryCard";

interface TodoListProps extends EntryActions {
  /** 정렬·필터를 마친 순서 */
  entries: HomeEntry[];
  editingId: string | null;
  onSubmitEdit: (entry: HomeEntry, draft: Draft) => void;
  onCancelEdit: () => void;
}

/** 통합 할 일 목록 (7.1-5 · FR-18~20). 순서는 lib/core/sort가 정한 그대로 그린다 */
export function TodoList({ entries, editingId, onSubmitEdit, onCancelEdit, ...actions }: TodoListProps) {
  if (entries.length === 0) {
    return <p className="rounded-[10px] border border-dashed border-line-2 p-6 text-center text-[15px] text-ink-2">조건에 맞는 항목이 없어요</p>;
  }
  return (
    <ul className="space-y-2.5">
      {entries.map((entry) => (
        <li key={`${entry.noticeId}:${entry.item.id}`} data-item-id={entry.item.id} data-done={entry.item.done || undefined}>
          {editingId === entry.item.id ? (
            <ItemEditor
              mode="edit"
              initial={entry.item}
              onSubmit={(draft) => onSubmitEdit(entry, draft)}
              onCancel={onCancelEdit}
            />
          ) : (
            <EntryCard entry={entry} {...actions} />
          )}
        </li>
      ))}
    </ul>
  );
}
