"use client";

import clsx from "clsx";
import { ImagePlus, X } from "lucide-react";
import { useCallback, useState, type DragEvent } from "react";
import { IMAGE_MAX_COUNT, IMAGE_TYPES } from "@/lib/ai/protocol";

interface ImageInputProps {
  images: File[];
  /** 거부 안내(형식·크기·장수) */
  messages: string[];
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
}

/** 미리보기. 주소는 ref 콜백에서 만들고 정리한다(개발 모드의 이중 실행에도 안전, 효과 안 setState 없음) */
function Preview({ file, alt }: { file: File; alt: string }) {
  const attach = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return;
      const url = URL.createObjectURL(file);
      img.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  // 브라우저 메모리의 미리보기라 next/image를 쓸 수 없다
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={attach} alt={alt} className="size-full object-cover" />;
}

/** 이미지 탭 (FR-02): 끌어다 놓기·파일 선택, 번호가 붙은 미리보기 */
export function ImageInput({ images, messages, onAdd, onRemove }: ImageInputProps) {
  const [dragging, setDragging] = useState(false);

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    onAdd([...event.dataTransfer.files]);
  }

  return (
    <div className="space-y-3">
      <label
        data-testid="image-dropzone"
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
        <ImagePlus aria-hidden="true" className="size-7 text-ink-2" />
        <span className="text-[15px] font-semibold">이미지를 끌어다 놓거나 눌러서 선택해 주세요</span>
        <span className="text-[13px] text-muted">
          PNG · JPG · WEBP, 최대 {IMAGE_MAX_COUNT}장, 장당 10MB · Ctrl/⌘+V로 붙여넣기도 돼요
        </span>
        <input
          type="file"
          multiple
          accept={IMAGE_TYPES.join(",")}
          className="sr-only"
          onChange={(event) => {
            onAdd([...(event.target.files ?? [])]);
            event.target.value = ""; // 같은 파일을 다시 고를 수 있게
          }}
        />
      </label>

      {messages.length > 0 && (
        <div role="status" className="space-y-0.5 text-[13px] font-semibold text-risk-t">
          {messages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}

      {images.length > 0 && (
        <ul className="grid grid-cols-3 gap-3">
          {images.map((file, i) => (
            <li key={`${file.name}-${file.size}-${i}`} className="relative aspect-[3/4] overflow-hidden rounded-lg border border-line bg-surface">
              <Preview file={file} alt={`${i + 1}번 이미지`} />
              <span
                aria-hidden="true"
                className="absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-ink text-[12px] font-bold text-lime"
              >
                {i + 1}
              </span>
              <button
                type="button"
                aria-label={`${i + 1}번 이미지 삭제`}
                onClick={() => onRemove(i)}
                className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-ink/80 text-white hover:bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
