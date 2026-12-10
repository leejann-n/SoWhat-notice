"use client";

import clsx from "clsx";
import { FileText, X } from "lucide-react";
import { useState, type DragEvent } from "react";
import { FILE_MESSAGES, type FileReading } from "@/lib/files";

export interface PickedFile {
  file: File;
  reading: FileReading;
}

interface FileInputProps {
  picked: PickedFile | null;
  /** 파일을 읽는 중 */
  busy: boolean;
  /** 거부·읽기 실패 안내 */
  message: string | null;
  onPick: (file: File) => void;
  onRemove: () => void;
}

/** 어떻게 읽었는지 한 줄로 */
function summary({ reading }: PickedFile): string {
  if (reading.kind === "scan") return `${reading.pages}쪽 · 스캔본이라 이미지로 읽어요`;
  const pages = reading.pages ? `${reading.pages}쪽 · ` : "";
  return `${pages}글자 ${reading.text.length.toLocaleString("en-US")}자`;
}

/** PDF·Word 탭 (FR-03): 끌어다 놓기·파일 선택, 파일명과 쪽수 */
export function FileInput({ picked, busy, message, onPick, onRemove }: FileInputProps) {
  const [dragging, setDragging] = useState(false);

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onPick(file);
  }

  return (
    <div className="space-y-3">
      <label
        data-testid="file-dropzone"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={clsx(
          "flex cursor-pointer flex-col items-center gap-1.5 rounded-[10px] border-2 border-dashed px-4 py-8 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink",
          dragging ? "border-ink bg-lime-s" : "border-field bg-surface",
        )}
      >
        <FileText aria-hidden="true" className="size-7 text-ink-2" />
        <span className="text-[15px] font-semibold">PDF·Word 파일을 끌어다 놓거나 눌러서 선택해 주세요</span>
        <span className="text-[13px] text-muted">
          .pdf · .docx, 최대 10MB · 10쪽 · 스캔 PDF는 5쪽까지 이미지로 읽어요
        </span>
        <input
          type="file"
          accept=".pdf,.docx"
          aria-label="PDF·Word 파일 선택"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onPick(file);
            event.target.value = ""; // 같은 파일을 다시 고를 수 있게
          }}
        />
      </label>

      {busy && (
        <p role="status" className="text-[13px] font-semibold text-ink-2">
          파일을 읽는 중이에요…
        </p>
      )}

      {message && (
        <p role="status" className="text-[13px] font-semibold text-risk-t">
          {message}
        </p>
      )}

      {picked && !busy && (
        <div
          data-testid="file-card"
          className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5"
        >
          <FileText aria-hidden="true" className="size-5 shrink-0 text-ink-2" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{picked.file.name}</p>
            <p className="text-[13px] text-muted">{summary(picked)}</p>
            {picked.reading.kind === "text" && picked.reading.truncated && (
              <p role="status" className="text-[13px] font-semibold text-ink-2">
                {FILE_MESSAGES.truncated}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label={`${picked.file.name} 지우기`}
            onClick={onRemove}
            className="grid size-8 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
