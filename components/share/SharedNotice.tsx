"use client";

// 읽기 전용 공유 화면 (FR-32). 로그인 없이 열리고, 체크·편집은 할 수 없다. [내 목록에 담기]로 내 저장소에 복사한다
import clsx from "clsx";
import { nanoid } from "nanoid";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, ItemCard, Marker, SegmentedControl } from "@/components/ui";
import { focusRing, TYPE_META } from "@/components/ui/styles";
import { SourcePane } from "@/components/notice/SourcePane";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { setFlash } from "@/lib/client/flash";
import { groupByType } from "@/lib/core/items";
import { getRepository } from "@/lib/store";
import { copyToMine, daysLeft, SHARE_MESSAGES, type SharedNotice as SharedNoticeData } from "@/lib/share/rules";

type Tab = "cards" | "source";
const NO_FLASH: ReadonlySet<string> = new Set();

export function SharedNotice({
  notice,
  expiresAt,
  ownNoticeId,
}: {
  notice: SharedNoticeData;
  expiresAt: string;
  /** 내가 공유한 공지를 내가 열었을 때만 있다 */
  ownNoticeId?: string;
}) {
  const router = useRouter();
  const wide = useMediaQuery("(min-width: 640px)", true);
  const [tab, setTab] = useState<Tab>("cards");
  const [now] = useState(() => new Date());
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sourceRef = useRef<HTMLDivElement>(null);
  const items = notice.items;

  // 카드 ↔ 원문 근거 이동은 결과 화면과 같다(읽기 전용이라 메모·편집은 없다)
  function goSource(id: string) {
    if (!items.find((i) => i.id === id)?.evidence) return;
    if (!wide) setTab("source");
    setTimeout(() => sourceRef.current?.querySelector(`[data-evidence~="${id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 0);
  }
  function goCard(ids: string[]) {
    if (!wide) setTab("cards");
    setTimeout(() => document.getElementById(`card-${ids[0]}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 0);
  }

  async function addToMine() {
    setAdding(true);
    setError(null);
    try {
      await getRepository().save(copyToMine(notice, () => nanoid(10), new Date()));
      setFlash(SHARE_MESSAGES.added);
      router.push("/");
    } catch {
      setError("담지 못했어요. 잠시 후 다시 시도해 주세요");
      setAdding(false);
    }
  }

  const days = daysLeft(expiresAt, now);
  const cardsHidden = !wide && tab !== "cards";
  const sourceHidden = !wide && tab !== "source";

  return (
    <main id="main-content" className="flex h-dvh flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-4 py-3 sm:px-6">
        <Link href="/" aria-label="그래서 뭐 해? 홈" className={`rounded-md text-[16px] font-extrabold ${focusRing}`}>
          그래서 <Marker animate={false}>뭐 해?</Marker>
        </Link>
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="truncate text-[20px] font-extrabold sm:text-[24px]">{notice.title.trim() || "제목 없는 공지"}</h1>
          <p className="text-[13px] text-muted">
            읽기 전용 · {days > 0 ? `${days}일 뒤에 사라져요` : "곧 사라져요"}
          </p>
        </div>
        {ownNoticeId ? (
          <Link
            href={`/notice/${ownNoticeId}`}
            className={`inline-flex h-9 items-center rounded-full bg-ink px-4 text-[14px] font-semibold text-white hover:bg-ink-2 ${focusRing}`}
          >
            내 공지예요 · 열기
          </Link>
        ) : (
          <Button size="sm" onClick={() => void addToMine()} disabled={adding}>
            {adding ? "담는 중이에요" : "내 목록에 담기"}
          </Button>
        )}
      </header>
      {error && (
        <p role="alert" className="shrink-0 bg-risk-s px-4 py-2 text-[13px] font-semibold text-ink sm:px-6">
          {error}
        </p>
      )}

      {!wide && (
        <div className="flex shrink-0 justify-center border-b border-line bg-surface px-4 py-2">
          <SegmentedControl
            label="보기"
            value={tab}
            onChange={setTab}
            options={[
              { value: "cards", label: `할 일 ${items.length}` },
              { value: "source", label: "원문" },
            ]}
          />
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div
          ref={sourceRef}
          data-testid="source-scroll"
          hidden={sourceHidden}
          className="min-w-0 overflow-y-auto p-4 sm:w-[52%] sm:shrink-0 sm:border-r sm:border-line sm:p-6 max-sm:flex-1 [&[hidden]]:hidden"
        >
          <SourcePane notice={notice} items={items} flashIds={NO_FLASH} onSelect={goCard} />
        </div>
        <div hidden={cardsHidden} className="relative min-w-0 flex-1 [&[hidden]]:hidden">
          <div data-testid="cards-scroll" className="relative h-full overflow-y-auto p-4 pb-24 sm:p-6">
            <div className="space-y-6">
              {groupByType(items).map((group) => {
                const meta = TYPE_META[group.type];
                return (
                  <section key={group.type} aria-labelledby={`group-${group.type}`} className="space-y-2.5">
                    <h2 id={`group-${group.type}`} className="flex items-baseline gap-1.5 text-[18px] font-bold">
                      <meta.icon aria-hidden="true" className={clsx("size-[18px] self-center", meta.text)} />
                      {meta.label}
                      <span className={clsx("num", meta.text)}>{group.items.length}</span>
                    </h2>
                    <ul className="space-y-2.5">
                      {group.items.map((item) => (
                        <li key={item.id} id={`card-${item.id}`} data-item-id={item.id} className="scroll-mt-4 rounded-[10px]">
                          <ItemCard item={item} now={now} showTypeLabel={false} readOnly onOpen={goSource} />
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
              {items.length === 0 && <p className="text-[15px] text-ink-2">정리된 항목이 없어요</p>}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
