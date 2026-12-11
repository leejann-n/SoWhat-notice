"use client";

import { useState, type ReactNode } from "react";
import {
  BottomSheet,
  Button,
  Chip,
  EmptyState,
  ItemCard,
  Marker,
  Mascot,
  NoteCard,
  ProgressBar,
  Ring,
  SegmentedControl,
  SidePanel,
  Skeleton,
  Stamp,
  Tile,
  Toast,
  TypeLabel,
  type ItemCardData,
} from "@/components/ui";

// 쇼케이스는 항상 같은 모습이도록 시각을 고정한다
const NOW = new Date("2026-12-09T10:00:00+09:00");

const ITEMS: ItemCardData[] = [
  {
    id: "d1",
    type: "deadline",
    text: "PRD 문서 질문게시판에 제출하기",
    detail: "PPT 또는 PDF",
    due: { date: "2026-12-09", time: "12:30", raw: "12월 9일 12:30" },
    done: false,
    needsReview: false,
  },
  {
    id: "d2",
    type: "deadline",
    text: "후기 작성해서 올리기",
    due: { date: "2026-12-11", raw: "금요일" },
    done: false,
    needsReview: true,
  },
  {
    id: "d3",
    type: "deadline",
    text: "참가비 입금하기",
    due: { date: "2026-12-20", raw: "12월 20일" },
    done: true,
    needsReview: false,
  },
  { id: "t1", type: "todo", text: "제목 형식 「[이름] 프로젝트 문서 제출」 지키기", done: false, needsReview: false },
  { id: "r1", type: "risk", text: "미제출 시 이후 과정 참여가 어려울 수 있음", done: false, needsReview: false },
  { id: "x1", type: "dont", text: "제출 이후 개발 시작하지 않기", done: false, needsReview: false },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section data-testid={`ui-${id}`} aria-labelledby={`h-${id}`} className="min-w-0">
      <h2 id={`h-${id}`} className="mb-3 text-[18px] font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Showcase() {
  const [items, setItems] = useState(ITEMS);
  const [view, setView] = useState("list");
  const [chip, setChip] = useState(true);
  const [toast, setToast] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [panel, setPanel] = useState(false);

  const toggle = (id: string) =>
    setItems((all) => all.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));

  return (
    <main className="mx-auto max-w-[1080px] px-4 py-8 sm:px-6">
      <h1 className="text-[24px] font-extrabold">
        <Marker>Ink &amp; Lime</Marker> 디자인 시스템
      </h1>
      <p className="mt-2 text-[13px] text-muted">개발 환경 전용 쇼케이스예요. 모든 공통 컴포넌트를 한 화면에서 봐요.</p>

      <div className="mt-8 grid gap-10 md:grid-cols-2">
        <Section id="colors" title="색상 토큰">
          <div className="grid grid-cols-5 gap-2 text-[11px]">
            {[
              ["ink", "bg-ink text-white"],
              ["ink-2", "bg-ink-2 text-white"],
              ["muted", "bg-muted text-white"],
              ["canvas", "bg-canvas border border-line"],
              ["surface", "bg-surface border border-line"],
              ["line", "bg-line"],
              ["line-2", "bg-line-2"],
              ["lime", "bg-lime"],
              ["lime-d", "bg-lime-d"],
              ["lime-s", "bg-lime-s"],
            ].map(([name, cls]) => (
              <div key={name} className={`grid h-12 place-items-center rounded-md ${cls}`}>
                {name}
              </div>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2 text-[11px]">
            {[
              ["deadline", "bg-deadline", "bg-deadline-s", "bg-deadline-hl"],
              ["todo", "bg-todo", "bg-todo-s", "bg-todo-hl"],
              ["risk", "bg-risk", "bg-risk-s", "bg-risk-hl"],
              ["dont", "bg-dont", "bg-dont-s", "bg-dont-hl"],
            ].map(([name, a, b, c]) => (
              <div key={name} className="overflow-hidden rounded-md border border-line">
                <div className={`h-6 ${a}`} />
                <div className={`h-4 ${b}`} />
                <div className={`h-4 ${c}`} />
                <p className="px-1 py-0.5 text-center">{name}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section id="type" title="글꼴 · 형광펜 · 줄노트">
          <p className="text-[24px] font-extrabold">화면 제목 24/800</p>
          <p className="text-[18px] font-bold">섹션 18/700</p>
          <p className="text-[15px] font-semibold">카드 문장 15/600</p>
          <p className="text-[15px] leading-[1.8]">
            본문 15/400. 12월 9일(수) <Marker type="deadline">오후 12:30까지</Marker> 제출해 주세요.{" "}
            <Marker type="todo">링크를 첨부</Marker>하고 <Marker type="risk">늦으면 감점</Marker>,{" "}
            <Marker type="dont">복사 금지</Marker>예요.
          </p>
          <p className="text-[13px] text-muted">
            보조 13/400 · 숫자 <span className="num">D-3 12:30 1234567890</span>
          </p>
          <p className="ruled mt-3 bg-surface px-3 text-[15px]">
            줄노트 원문 패널이에요. 긴 공지의 원문이 이렇게 줄 위에 놓여요. 줄이 두세 줄 이어져도 글자가 줄에 맞게 앉아요.
          </p>
        </Section>

        <Section id="button" title="Button · Chip · SegmentedControl">
          <div className="flex flex-wrap items-center gap-2">
            <Button>＋ 새 공지</Button>
            <Button variant="line">취소</Button>
            <Button variant="text">나중에</Button>
            <Button size="sm">작은 버튼</Button>
            <Button disabled>비활성</Button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Chip>마감</Chip>
            <Chip selected={chip} onClick={() => setChip((v) => !v)}>
              할 일
            </Chip>
            <Chip onClick={() => {}}>놓치면</Chip>
          </div>
          <div className="mt-3">
            <SegmentedControl
              label="보기 방식"
              value={view}
              onChange={setView}
              options={[
                { value: "list", label: "목록" },
                { value: "cal", label: "달력" },
                { value: "raw", label: "원문" },
              ]}
            />
          </div>
        </Section>

        <Section id="stamp" title="Stamp · TypeLabel">
          <div className="flex flex-wrap items-center gap-4">
            <Stamp kind="hot" label="D-DAY" time="12:30" />
            <Stamp kind="hot" label="지남" />
            <Stamp kind="warn" label="D-2" />
            <Stamp kind="gray" label="D-12" />
            <Stamp kind="warn" label="D-1" pop />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <TypeLabel type="deadline" />
            <TypeLabel type="todo" />
            <TypeLabel type="risk" />
            <TypeLabel type="dont" />
          </div>
        </Section>

        <div className="md:col-span-2">
          <Section id="itemcard" title="ItemCard">
            <div className="grid gap-3 md:grid-cols-2">
              {items.map((item) => (
                <ItemCard key={item.id} item={item} now={NOW} onToggle={toggle} onOpen={() => {}} />
              ))}
            </div>
            <h3 className="mt-6 mb-1 text-[15px] font-bold">showTypeLabel={"{false}"} — 유형별 그룹 제목 아래</h3>
            <p className="mb-3 text-[13px] text-muted">
              그룹 제목이 유형을 알려 주므로 카드의 라벨은 숨겨요. 화면 낭독기에는 유형이 글자로 읽혀요.
            </p>
            <div data-testid="ui-itemcard-grouped" className="grid gap-4 md:grid-cols-2">
              {(["deadline", "todo", "risk", "dont"] as const).map((type) => (
                <div key={type} className="space-y-2">
                  <h4 className="flex items-center gap-1.5 text-[13px] font-bold text-ink-2">
                    <TypeLabel type={type} />
                    <span className="text-muted">{items.filter((i) => i.type === type).length}개</span>
                  </h4>
                  {items
                    .filter((i) => i.type === type)
                    .slice(0, 1)
                    .map((item) => (
                      <ItemCard
                        key={item.id}
                        item={item}
                        now={NOW}
                        onToggle={toggle}
                        showTypeLabel={false}
                      />
                    ))}
                </div>
              ))}
            </div>
          </Section>
        </div>

        <Section id="notecard" title="NoteCard">
          <div className="grid gap-5 px-1 pt-2 sm:grid-cols-2">
            <NoteCard title="프로젝트 문서 제출 안내" meta="12/9 추가" done={2} total={6} tilt={1} onOpen={() => {}} />
            <NoteCard title="12월 동아리 일정" meta="12/7 추가" done={5} total={5} tilt={-1} />
          </div>
        </Section>

        <Section id="progress" title="ProgressBar · Ring · Tile">
          <div className="space-y-3">
            <ProgressBar value={3} max={5} label="완료 진행률" />
            <div className="flex items-center gap-4">
              <Ring value={62} label="이번 주 완료율" />
              <Ring value={100} label="전체 완료율" size={56} />
              <Ring value={0} label="오늘 완료율" size={56} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Tile tone="ink" label="오늘 마감" value="2" sub="다음 마감 12:30" />
              <Tile label="이번 주 마감" value="5" sub="3개 남았어요" />
            </div>
          </div>
        </Section>

        <Section id="mascot" title="Mascot 쭉이">
          <div className="flex flex-wrap items-end gap-6">
            <Mascot size={160} title="쭉이" />
            <Mascot size={80} />
            <div className="text-center text-[13px] text-muted">
              <Mascot size={120} animate />
              <p>분석 중</p>
            </div>
          </div>
        </Section>

        <Section id="skeleton" title="Skeleton · EmptyState">
          <div className="space-y-2 rounded-[10px] border border-line bg-surface p-3.5">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-full" />
          </div>
          <div className="mt-3 rounded-[10px] border border-line bg-surface">
            <EmptyState
              title="추가한 공지가 없어요"
              description="공지를 추가하면 쭉이가 정리해 줘요"
              action={<Button>＋ 새 공지</Button>}
            />
          </div>
        </Section>

        <Section id="overlay" title="Toast · BottomSheet · SidePanel">
          <div className="flex flex-wrap gap-2">
            <Button variant="line" onClick={() => setToast(true)}>
              토스트 띄우기
            </Button>
            <Button variant="line" onClick={() => setSheet(true)}>
              바텀 시트 열기
            </Button>
            <Button variant="line" onClick={() => setPanel(true)}>
              사이드 패널 열기
            </Button>
          </div>
          <p className="mt-3 text-[13px] text-muted">ESC · 바깥 누르기 · (시트) 아래로 쓸기로 닫혀요.</p>
        </Section>
      </div>

      {toast && (
        <div className="fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
          <Toast message="공지를 삭제했어요" onAction={() => {}} onClose={() => setToast(false)} />
        </div>
      )}
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="메모">
        <p className="text-[15px] leading-[1.8]">제출처는 질문게시판이에요. 제목은 「[이름] 프로젝트 문서 제출」 형식으로 써요.</p>
        <Button className="mt-4" variant="line">
          링크 열기
        </Button>
      </BottomSheet>
      <SidePanel open={panel} onClose={() => setPanel(false)} title="메모">
        <p className="text-[15px] leading-[1.8]">오른쪽 패널(380px)이에요. 포커스는 패널 안에 갇혀요.</p>
        <Button className="mt-4" variant="line">
          링크 열기
        </Button>
      </SidePanel>
    </main>
  );
}
