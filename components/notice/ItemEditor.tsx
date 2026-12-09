"use client";

import { useEffect, useRef, useState } from "react";
import { Button, SegmentedControl } from "@/components/ui";
import { focusRing, TYPE_META } from "@/components/ui/styles";
import { TYPE_ORDER, validateDraft, type Draft } from "@/lib/core/items";
import type { Item } from "@/lib/core/types";

interface ItemEditorProps {
  mode: "edit" | "add";
  initial?: Item;
  onSubmit: (draft: Draft) => void;
  onCancel: () => void;
}

const field =
  "h-10 w-full rounded-lg border border-line-2 bg-surface px-3 text-[15px] placeholder:text-muted";

/** 카드 안에서 바로 고치는 폼 (FR-16): 유형 · 문장 · 보충 설명 · 마감 일시 */
export function ItemEditor({ mode, initial, onSubmit, onCancel }: ItemEditorProps) {
  const [draft, setDraft] = useState<Draft>({
    type: initial?.type ?? "todo",
    text: initial?.text ?? "",
    detail: initial?.detail ?? "",
    date: initial?.due?.date ?? "",
    time: initial?.due?.time ?? "",
  });
  const textRef = useRef<HTMLInputElement>(null);
  useEffect(() => textRef.current?.focus(), []);

  const { canSave, dueError } = validateDraft(draft);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  return (
    <form
      aria-label={mode === "add" ? "항목 직접 추가" : "항목 수정"}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) onSubmit(draft);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onCancel();
        }
      }}
      className="space-y-3 rounded-[10px] border border-ink bg-surface p-3.5 shadow-[0_3px_10px_rgba(0,0,0,0.04)]"
    >
      <SegmentedControl
        label="유형"
        value={draft.type}
        onChange={(type) => set("type", type)}
        options={TYPE_ORDER.map((type) => ({ value: type, label: TYPE_META[type].label }))}
      />
      <label className="block space-y-1">
        <span className="text-[13px] font-semibold text-ink-2">문장</span>
        <input
          ref={textRef}
          value={draft.text}
          maxLength={60}
          onChange={(event) => set("text", event.target.value)}
          placeholder="해야 할 일을 한 줄로 적어 주세요"
          className={`${field} ${focusRing}`}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-[13px] font-semibold text-ink-2">보충 설명 (선택)</span>
        <input
          value={draft.detail ?? ""}
          maxLength={100}
          onChange={(event) => set("detail", event.target.value)}
          className={`${field} ${focusRing}`}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="space-y-1">
          <span className="block text-[13px] font-semibold text-ink-2">
            {draft.type === "deadline" ? "마감 날짜" : "날짜 (선택)"}
          </span>
          <input
            type="date"
            value={draft.date ?? ""}
            onChange={(event) => set("date", event.target.value)}
            className={`${field} w-auto ${focusRing}`}
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[13px] font-semibold text-ink-2">시각 (선택)</span>
          <input
            type="time"
            value={draft.time ?? ""}
            disabled={!draft.date}
            onChange={(event) => set("time", event.target.value)}
            className={`${field} w-auto disabled:opacity-40 ${focusRing}`}
          />
        </label>
      </div>
      {dueError && (
        <p role="alert" className="text-[13px] font-semibold text-deadline-t">
          {dueError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="line" size="sm" onClick={onCancel}>
          취소
        </Button>
        <Button size="sm" type="submit" disabled={!canSave}>
          {mode === "add" ? "추가" : "확인"}
        </Button>
      </div>
    </form>
  );
}
