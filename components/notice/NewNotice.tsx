"use client";

import { GENERIC_ERROR } from "@/lib/copy";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Dialog } from "@/components/home/Dialog";
import { Button, Marker, SegmentedControl } from "@/components/ui";
import { TEXT_MAX, TEXT_MIN } from "@/lib/ai/protocol";
import { AnalyzeCancelled, analyze, type AnalyzeInput, type Stage } from "@/lib/client/analyze";
import { addImages } from "@/lib/client/imageRules";
import { savePending } from "@/lib/client/pending";
import { createStagePacer, type StagePacer } from "@/lib/client/stagePacer";
import { FileReadError, readFile } from "@/lib/files";
import { resizeImage } from "@/lib/client/resizeImage";
import { todayInSeoul } from "@/lib/core/dates";
import { LINK_ONLY_MESSAGE, parseShare, stripShareParams } from "@/lib/core/share";
import { nanoid } from "nanoid";
import { exampleBResult } from "@/lib/exampleResult";
import { EXAMPLE_B } from "@/lib/examples";
import { AnalyzingView } from "./AnalyzingView";
import { FileInput, type PickedFile } from "./FileInput";
import { ImageInput } from "./ImageInput";
import { NoticeDateChip } from "./NoticeDateChip";

type Mode = "text" | "image" | "file";
type PendingSource = "text" | "image" | "pdf" | "docx";
const MODES = [
  { value: "text", label: "텍스트" },
  { value: "image", label: "이미지" },
  { value: "file", label: "PDF·Word" },
] as const;

const NOTICE = "🔒 입력한 공지는 분석을 위해 AI에 전송돼요. 로그인하지 않으면 이 브라우저에만 저장돼요."; // D3 게스트
const RESIZE_FAILED = "이미지를 처리하지 못했어요. 다른 이미지로 다시 시도해 주세요";
const number = (n: number) => n.toLocaleString("en-US");

/** 새 공지(7.3)와 분석 중(7.4) 화면. 입력은 분석 중에도 이 상태에 남아 있어서 오류·취소 뒤에도 보존된다 */
export function NewNotice({ initialExample = false }: { initialExample?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("text");
  const [text, setText] = useState(initialExample ? EXAMPLE_B : "");
  const [images, setImages] = useState<File[]>([]);
  const [imageMessages, setImageMessages] = useState<string[]>([]);
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [fileMessage, setFileMessage] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [noticeDate, setNoticeDate] = useState(() => todayInSeoul());
  const [phase, setPhase] = useState<"input" | "analyzing">("input");
  const [stage, setStage] = useState<Stage>("read");
  const [error, setError] = useState<string | null>(null);
  const [confirmOver, setConfirmOver] = useState(false);
  const [shared, setShared] = useState<"text" | "linkOnly" | null>(null); // 다른 앱의 [공유]로 열렸을 때 (D57)

  const textarea = useRef<HTMLTextAreaElement>(null);
  const running = useRef<AbortController | null>(null);
  const pacer = useRef<StagePacer | null>(null);
  const picking = useRef(0); // 늦게 끝난 이전 파일 읽기를 버리려고

  const trimmed = text.trim().length;
  const overBy = mode === "text" ? Math.max(0, text.length - TEXT_MAX) : 0;
  const overMessage = `${number(TEXT_MAX)}자까지만 읽어요. 나머지 ${number(overBy)}자는 빠져요`;
  const canSubmit =
    phase === "input" &&
    ((mode === "text" && trimmed >= TEXT_MIN) ||
      (mode === "image" && images.length > 0) ||
      (mode === "file" && picked !== null && !fileBusy));
  // 글로 보내는 입력(붙여 넣은 글, 글자로 읽은 파일)은 "글자 읽기" 단계를 건너뛴다
  const textLike = mode === "text" || (mode === "file" && picked?.reading.kind === "text");

  // 다른 앱의 [공유]로 열렸으면(/new?text=&title=&url=) 입력칸에 채운다. 자동으로 분석하지 않는다.
  // 서버를 거치지 않고 브라우저에서만 읽고, 채운 뒤에는 주소창에서 공유 내용을 지워 새로고침·방문 기록에 남지 않게 한다 (D57)
  useEffect(() => {
    const received = parseShare(window.location.search);
    if (received.kind === "none") return;
    // 서버 렌더링 때는 주소창을 알 수 없어서(hydration 불일치) 마운트 뒤에 한 번만 읽어 채운다
    /* eslint-disable react-hooks/set-state-in-effect */
    if (received.kind === "text") setText(received.text);
    setShared(received.kind);
    /* eslint-enable react-hooks/set-state-in-effect */
    const { pathname, search, hash } = window.location;
    window.history.replaceState(window.history.state, "", pathname + stripShareParams(search) + hash);
  }, []);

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

  async function pickFile(file: File) {
    const ticket = ++picking.current;
    setFileBusy(true);
    setFileMessage(null);
    setPicked(null);
    setError(null);
    try {
      const reading = await readFile(file);
      if (ticket === picking.current) setPicked({ file, reading });
    } catch (failure) {
      if (ticket !== picking.current) return;
      setFileMessage(failure instanceof FileReadError ? failure.message : "파일을 읽지 못했어요. 다른 파일로 다시 시도해 주세요");
    } finally {
      if (ticket === picking.current) setFileBusy(false);
    }
  }

  function removeFile() {
    picking.current++;
    setPicked(null);
    setFileMessage(null);
    setFileBusy(false);
  }

  /** [쭉 정리하기]·다시 시도·Ctrl+Enter의 입구. 5,000자를 넘으면 빠지는 분량을 먼저 알리고 확인을 받는다 */
  function request() {
    if (!canSubmit) return;
    if (overBy > 0) {
      setConfirmOver(true);
      return;
    }
    void start();
  }

  async function start() {
    if (!canSubmit) return;
    const controller = new AbortController();
    running.current?.abort();
    pacer.current?.stop();
    running.current = controller;
    // 단계는 최소 0.4초씩 보여 준다. 동작 줄이기면 바로 (FR-13)
    const paced = createStagePacer({
      textInput: textLike,
      reduced: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
      onChange: setStage,
    });
    pacer.current = paced;
    setError(null);
    setStage("read");
    setPhase("analyzing");

    try {
      let input: AnalyzeInput;
      let source: PendingSource = "text";
      if (mode === "text") {
        input = { text: text.slice(0, TEXT_MAX), noticeDate }; // 5,000자 넘는 부분은 확인을 받은 뒤 뺀다
      } else if (mode === "file" && picked) {
        const { reading } = picked;
        if (reading.kind === "text") {
          input = { text: reading.text, noticeDate };
          source = reading.source;
        } else {
          // 스캔 PDF: 쪽을 이미지로 그려 이미지 경로로 보낸다(합계 3.5MB 이내). 원문 안내는 이미지와 같다
          const pages = await reading.render();
          if (controller.signal.aborted) return;
          input = { images: pages, noticeDate, source: "pdf" };
          source = "image";
        }
      } else {
        source = "image";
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
      const id = savePending({ result, noticeDate, source });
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
      setError(failure instanceof Error ? failure.message : GENERIC_ERROR);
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
      request();
    }
  }

  if (phase === "analyzing") {
    return (
      <main id="main-content" className="mx-auto w-full max-w-[720px] px-4 py-8">
        <AnalyzingView stage={stage} textInput={textLike} onCancel={cancel} />
      </main>
    );
  }

  return (
    <main id="main-content" className="mx-auto w-full max-w-[720px] px-4 py-8">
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
          <Button size="sm" variant="line" disabled={!canSubmit} onClick={request}>
            다시 시도
          </Button>
        </div>
      )}

      <div className="mt-4">
        {shared === "linkOnly" && (
          <p role="status" className="mb-3 rounded-[10px] border border-field bg-surface px-4 py-3 text-[15px] break-keep">
            {LINK_ONLY_MESSAGE}
          </p>
        )}
        {mode === "text" && (
          <>
            {shared === "text" && <p className="mb-1.5 text-[13px] text-muted">공유로 받은 내용이에요</p>}
            <textarea
              ref={textarea}
              aria-label="공지 글"
              value={text}
              placeholder="단톡방이나 게시판의 공지를 여기에 붙여 넣어 주세요"
              onChange={(event) => {
                setText(event.target.value);
                setError(null);
              }}
              onKeyDown={onKeyDown}
              className="ruled min-h-[280px] w-full resize-y rounded-lg border border-field bg-surface py-0 pr-4 pl-4 text-[15px] placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <p role="status" className={clsx("font-semibold", overBy > 0 ? "text-risk-t" : "text-transparent")}>
                {overBy > 0 ? overMessage : "."}
              </p>
              <p className={clsx("tabular-nums", overBy > 0 ? "font-semibold text-risk-t" : "text-muted")}>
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
          <FileInput picked={picked} busy={fileBusy} message={fileMessage} onPick={(file) => void pickFile(file)} onRemove={removeFile} />
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <NoticeDateChip value={noticeDate} onChange={setNoticeDate} />
        <Button variant="text" size="sm" onClick={fillExample}>
          예시 공지 넣기
        </Button>
        <Button className="ml-auto" disabled={!canSubmit} onClick={request}>
          쭉 정리하기 →
        </Button>
      </div>

      <p className="mt-6 text-[13px] break-keep text-muted">{NOTICE}</p>

      {confirmOver && (
        <Dialog title="글이 길어요" onClose={() => setConfirmOver(false)}>
          <p className="mt-2 text-[15px] break-keep text-ink-2">{overMessage}</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="line" onClick={() => setConfirmOver(false)}>
              취소
            </Button>
            <Button
              onClick={() => {
                setConfirmOver(false);
                void start();
              }}
            >
              이대로 정리하기
            </Button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
