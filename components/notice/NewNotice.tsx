"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, Marker, SegmentedControl } from "@/components/ui";
import { IMAGE_MAX_COUNT, TEXT_MAX, TEXT_MIN } from "@/lib/ai/protocol";
import { AnalyzeCancelled, analyze, type AnalyzeInput, type Stage } from "@/lib/client/analyze";
import { addImages } from "@/lib/client/imageRules";
import { savePending } from "@/lib/client/pending";
import { createStagePacer, type StagePacer } from "@/lib/client/stagePacer";
import { resizeImage } from "@/lib/client/resizeImage";
import { todayInSeoul } from "@/lib/core/dates";
import { nanoid } from "nanoid";
import { exampleBResult } from "@/lib/exampleResult";
import { EXAMPLE_B } from "@/lib/examples";
import { AnalyzingView } from "./AnalyzingView";
import { ImageInput } from "./ImageInput";
import { NoticeDateChip } from "./NoticeDateChip";

type Mode = "text" | "image" | "file";
const MODES = [
  { value: "text", label: "텍스트" },
  { value: "image", label: "이미지" },
  { value: "file", label: "PDF·Word" },
] as const;

const NOTICE = "🔒 입력한 공지는 분석을 위해 AI에 전송돼요. 로그인하지 않으면 이 브라우저에만 저장돼요."; // D3 게스트
const RESIZE_FAILED = "이미지를 처리하지 못했어요. 다른 이미지로 다시 시도해 주세요";
const number = (n: number) => n.toLocaleString("en-US");

/** 던지기(7.3)와 분석 중(7.4) 화면. 입력은 분석 중에도 이 상태에 남아 있어서 오류·취소 뒤에도 보존된다 */
export function NewNotice({ initialExample = false }: { initialExample?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("text");
  const [text, setText] = useState(initialExample ? EXAMPLE_B : "");
  const [images, setImages] = useState<File[]>([]);
  const [imageMessages, setImageMessages] = useState<string[]>([]);
  const [noticeDate, setNoticeDate] = useState(() => todayInSeoul());
  const [phase, setPhase] = useState<"input" | "analyzing">("input");
  const [stage, setStage] = useState<Stage>("read");
  const [error, setError] = useState<string | null>(null);

  const textarea = useRef<HTMLTextAreaElement>(null);
  const running = useRef<AbortController | null>(null);
  const pacer = useRef<StagePacer | null>(null);

  const trimmed = text.trim().length;
  const canSubmit =
    phase === "input" && ((mode === "text" && trimmed >= TEXT_MIN) || (mode === "image" && images.length > 0));

  // 화면에 들어오면, 그리고 입력 화면으로 돌아올 때마다 입력란에 포커스
  useEffect(() => {
    if (phase === "input" && mode === "text") textarea.current?.focus();
  }, [phase, mode]);

  // 분석 중에 화면을 떠나면 요청을 멈춘다
  useEffect(
    () => () => {
      running.current?.abort();
      pacer.current?.stop();
    },
    [],
  );

  function addFiles(files: File[]) {
    const { accepted, messages } = addImages(images.length, files);
    setImageMessages(messages);
    if (accepted.length) {
      setImages([...images, ...accepted]);
      setError(null);
    }
  }

  // Ctrl/⌘+V로 붙여넣은 이미지 (이미지 탭에서만)
  useEffect(() => {
    if (mode !== "image" || phase !== "input") return;
    const onPaste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (!files.length) return;
      event.preventDefault();
      addFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  async function start() {
    if (!canSubmit) return;
    const controller = new AbortController();
    running.current?.abort();
    pacer.current?.stop();
    running.current = controller;
    // 단계는 최소 0.4초씩 보여 준다. 동작 줄이기면 바로 (FR-13)
    const paced = createStagePacer({
      textInput: mode === "text",
      reduced: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
      onChange: setStage,
    });
    pacer.current = paced;
    setError(null);
    setStage("read");
    setPhase("analyzing");

    try {
      let input: AnalyzeInput;
      if (mode === "text") {
        input = { text, noticeDate };
      } else {
        const resized = await Promise.all(images.map(resizeImage)).catch(() => null);
        if (controller.signal.aborted) return;
        if (!resized) {
          setError(RESIZE_FAILED);
          setPhase("input");
          return;
        }
        input = { images: resized, noticeDate };
      }

      const result = await analyze(input, { signal: controller.signal, onStage: paced.push });
      await paced.finish();
      if (controller.signal.aborted) return;
      const id = savePending({ result, noticeDate, source: mode === "text" ? "text" : "image" });
      router.push(`/notice/${id}`); // 저장은 결과 화면에서 한다
    } catch (failure) {
      paced.stop();
      if (failure instanceof AnalyzeCancelled || controller.signal.aborted) return;
      // 예시 공지는 AI가 실패해도 미리 저장한 결과로 체험할 수 있다 (FR-23)
      if (mode === "text" && text === EXAMPLE_B) {
        // 예시를 여러 번 저장해도 항목 id가 겹치지 않게 새 id를 붙인다 (D46)
        const example = exampleBResult(noticeDate);
        const fresh = { ...example, items: example.items.map((item) => ({ ...item, id: nanoid(10) })) };
        const id = savePending({ result: fresh, noticeDate, source: "text", example: true });
        router.push(`/notice/${id}`);
        return;
      }
      setError(failure instanceof Error ? failure.message : "문제가 생겼어요. 잠시 후 다시 시도해 주세요");
      setPhase("input");
    }
  }

  function cancel() {
    running.current?.abort();
    pacer.current?.stop();
    setPhase("input");
  }

  function fillExample() {
    setMode("text");
    setText(EXAMPLE_B);
    setNoticeDate(todayInSeoul()); // 상대 날짜("내일")의 기준을 오늘로
    setError(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void start();
    }
  }

  if (phase === "analyzing") {
    return (
      <main className="mx-auto w-full max-w-[720px] px-4 py-8">
        <AnalyzingView stage={stage} textInput={mode === "text"} onCancel={cancel} />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[720px] px-4 py-8">
      <h1 className="text-[24px] leading-snug font-extrabold">
        쭉이에게 무엇을 <Marker>던질까요?</Marker>
      </h1>

      <div className="mt-5">
        <SegmentedControl
          label="입력 방식"
          options={[...MODES]}
          value={mode}
          onChange={(next) => {
            setMode(next);
            setImageMessages([]);
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-deadline/40 bg-deadline-s px-4 py-3 text-[15px]"
        >
          <p className="min-w-0 flex-1 break-keep">{error}</p>
          <Button size="sm" variant="line" disabled={!canSubmit} onClick={() => void start()}>
            다시 시도
          </Button>
        </div>
      )}

      <div className="mt-4">
        {mode === "text" && (
          <>
            <textarea
              ref={textarea}
              aria-label="공지 글"
              value={text}
              maxLength={TEXT_MAX}
              placeholder="단톡방이나 게시판의 공지를 여기에 붙여 넣어 주세요"
              onChange={(event) => {
                setText(event.target.value.slice(0, TEXT_MAX));
                setError(null);
              }}
              onKeyDown={onKeyDown}
              className="ruled min-h-[280px] w-full resize-y rounded-lg border border-line bg-surface py-0 pr-4 pl-4 text-[15px] placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <p className={clsx("font-semibold", text.length >= TEXT_MAX ? "text-risk-t" : "text-transparent")} aria-live="polite">
                {text.length >= TEXT_MAX ? "5,000자까지 넣을 수 있어요" : "."}
              </p>
              <p className="tabular-nums text-muted">
                {number(text.length)} / {number(TEXT_MAX)}자
              </p>
            </div>
            {text.length > 0 && trimmed < TEXT_MIN && (
              <p className="mt-1 text-[13px] text-ink-2">조금 더 긴 공지를 넣어 주세요</p>
            )}
          </>
        )}

        {mode === "image" && (
          <ImageInput
            images={images}
            messages={imageMessages}
            onAdd={addFiles}
            onRemove={(index) => {
              setImages(images.filter((_, i) => i !== index));
              setImageMessages([]);
            }}
          />
        )}

        {mode === "file" && (
          <div className="rounded-[10px] border-2 border-dashed border-line-2 bg-surface px-4 py-10 text-center">
            <p className="text-[18px] font-bold">곧 지원돼요</p>
            <p className="mt-1 text-[13px] text-muted">
              지금은 텍스트와 이미지로 던질 수 있어요. 이미지는 최대 {IMAGE_MAX_COUNT}장까지예요.
            </p>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <NoticeDateChip value={noticeDate} onChange={setNoticeDate} />
        <Button variant="text" size="sm" onClick={fillExample}>
          예시 공지 넣기
        </Button>
        <Button className="ml-auto" disabled={!canSubmit} onClick={() => void start()}>
          쭉 정리하기 →
        </Button>
      </div>

      <p className="mt-6 text-[13px] break-keep text-muted">{NOTICE}</p>
    </main>
  );
}
