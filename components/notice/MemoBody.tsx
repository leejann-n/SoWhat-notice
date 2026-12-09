"use client";

import clsx from "clsx";
import { Calendar, Check, Copy, ExternalLink, Link2, Pencil, Pin, Quote, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, Stamp, TypeLabel } from "@/components/ui";
import { focusRing } from "@/components/ui/styles";
import { formatDue } from "@/lib/core/dates";
import { getDday } from "@/lib/core/dday";
import type { Item } from "@/lib/core/types";

export const NOTE_MAX = 500;

/** 원문에 있던 주소라도 화면에는 http(s)만 링크로 낸다 (FR-35) */
function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

interface MemoBodyProps {
  item: Item;
  noticeTitle: string;
  now: Date;
  onNote: (text: string) => void;
  onShowSource: () => void;
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Link2;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-ink-2">
        <Icon aria-hidden="true" className="size-4" />
        {title}
      </h3>
      {children}
    </section>
  );
}

function CopyButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="line"
      aria-label={`${url} 복사`}
      onClick={() => {
        void navigator.clipboard?.writeText(url).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? (
        <Check aria-hidden="true" className="size-3.5" />
      ) : (
        <Copy aria-hidden="true" className="size-3.5" />
      )}
      {copied ? "복사했어요" : "복사"}
    </Button>
  );
}

/** 할 일 메모 본문 (7.6 · FR-35). 링크·정보가 없으면 그 칸은 숨긴다 */
export function MemoBody({ item, noticeTitle, now, onNote, onShowSource }: MemoBodyProps) {
  const stamp = item.due ? getDday(item.due, now) : null;
  const links = item.memo.links.flatMap((link) => {
    const href = safeHref(link.url);
    return href ? [{ ...link, href }] : [];
  });
  const note = item.memo.note ?? "";

  return (
    <div className="space-y-5">
      <section aria-label="요약" className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <TypeLabel type={item.type} />
            <p
              className={clsx(
                "text-[18px] leading-snug font-bold break-keep",
                item.done && "text-muted line-through",
              )}
            >
              {item.text}
            </p>
          </div>
          {stamp && <Stamp kind={stamp.kind} label={stamp.label} time={stamp.time} />}
        </div>
        {item.due && <p className="num text-ink-2">{formatDue(item.due)}</p>}
        {item.detail && <p className="text-[13px] break-keep text-ink-2">{item.detail}</p>}
        <p className="text-[13px] text-muted">출처 · {noticeTitle}</p>
      </section>

      {links.length > 0 && (
        <Section icon={Link2} title="링크">
          <ul className="space-y-2">
            {links.map((link) => (
              <li key={link.href} className="space-y-1.5 rounded-lg border border-line p-2.5">
                <p className="text-[15px] font-semibold break-keep">{link.label}</p>
                <p className="text-[13px] break-all text-ink-2">{link.url}</p>
                <div className="flex gap-2">
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={clsx(
                      "inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-white hover:bg-ink-2",
                      focusRing,
                    )}
                  >
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                    열기
                  </a>
                  <CopyButton url={link.url} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {item.memo.facts.length > 0 && (
        <Section icon={Pin} title="핵심 정보">
          <dl className="divide-y divide-line rounded-lg border border-line">
            {item.memo.facts.map((fact) => (
              <div key={`${fact.label}:${fact.value}`} className="flex gap-3 px-3 py-2 text-[15px]">
                <dt className="w-20 shrink-0 text-[13px] leading-[22px] font-semibold text-ink-2">
                  {fact.label}
                </dt>
                <dd className="min-w-0 break-keep">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      <Section icon={Quote} title="원문 근거">
        {item.evidence ? (
          <div className="space-y-2">
            <blockquote className="rounded-lg bg-canvas px-3 py-2 text-[15px] break-keep">
              {item.evidence.quote}
            </blockquote>
            <Button size="sm" variant="line" onClick={onShowSource}>
              원문에서 보기
            </Button>
          </div>
        ) : (
          <p className="text-[13px] text-muted">
            {item.origin === "user" ? "직접 추가한 항목이라 근거가 없어요" : "근거를 찾지 못했어요"}
          </p>
        )}
      </Section>

      <Section icon={Pencil} title="내 메모">
        <textarea
          aria-label="내 메모"
          value={note}
          maxLength={NOTE_MAX}
          rows={4}
          onChange={(event) => onNote(event.target.value)}
          placeholder="나만 볼 메모를 적어 두세요"
          className={clsx(
            "w-full resize-none rounded-lg border border-line-2 bg-surface px-3 py-2 text-[15px] placeholder:text-muted",
            focusRing,
          )}
        />
        <p className="num text-right text-muted">
          {note.length}/{NOTE_MAX}
        </p>
      </Section>
    </div>
  );
}

interface MemoActionsProps {
  done: boolean;
  onToggleDone: () => void;
  /** 좁은 화면에서는 카드에 ✎·✕가 없어서 메모 아래에 [수정]·[삭제]를 둔다 */
  onEdit?: () => void;
  onDelete?: () => void;
}

/** 메모 아래 버튼: [✓ 완료] [📅 캘린더](STEP 9 전까지 쓸 수 없음) */
export function MemoActions({ done, onToggleDone, onEdit, onDelete }: MemoActionsProps) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Button className="flex-1" onClick={onToggleDone} aria-pressed={done}>
          <Check aria-hidden="true" className="size-4" />
          {done ? "완료 취소" : "완료"}
        </Button>
        <Button className="flex-1" variant="line" disabled title="곧 만나요">
          <Calendar aria-hidden="true" className="size-4" />
          캘린더
        </Button>
      </div>
      {(onEdit || onDelete) && (
        <div className="flex gap-2">
          {onEdit && (
            <Button className="flex-1" variant="line" onClick={onEdit}>
              <Pencil aria-hidden="true" className="size-4" />
              수정
            </Button>
          )}
          {onDelete && (
            <Button className="flex-1" variant="line" onClick={onDelete}>
              <X aria-hidden="true" className="size-4" />
              삭제
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
