// 소개 화면의 시연 그림: 긴 공지가 4종 카드로 갈라지고, 원문의 근거 문장에 라임 형광펜이 칠해진다 (D52).
// CSS와 SVG로만 만든다(이미지·영상 파일 없음). 끝난 장면이 기본 모양이라, 동작 줄이기에서는 globals.css가 애니메이션을 꺼서 마지막 장면만 보인다.
// 글자는 SVG <text>라 가장 큰 글자 요소(LCP)가 되지 않고, 첫 장면(원문)이 처음부터 보여서 h1이 먼저 그려지는 데 방해되지 않는다.
import type { CSSProperties } from "react";

export const DEMO_CARDS = [
  { type: "deadline", label: "마감", title: "신청서 내기", evidence: "금요일 19시까지 신청서를 내 주세요", text: "fill-deadline-t", bar: "fill-deadline" },
  { type: "todo", label: "할 일", title: "학생증 챙기기", evidence: "준비물은 학생증이에요", text: "fill-todo-t", bar: "fill-todo" },
  { type: "risk", label: "놓치면", title: "선착순 30명", evidence: "선착순 30명, 늦으면 참여가 어려워요", text: "fill-risk-t", bar: "fill-risk" },
  { type: "dont", label: "금지", title: "교내 주차", evidence: "교내 주차는 할 수 없어요", text: "fill-dont-t", bar: "fill-dont" },
] as const;

// 원문에는 날짜를 박지 않는다(날짜가 지나면 낡아 보이므로 요일 표현을 쓴다)
// 원문 줄 배치: 근거 문장 4개를 흐린 막대(긴 글의 나머지) 사이사이에 둔다
const ROWS: ({ filler: number } | { evidence: number })[] = [
  { filler: 300 }, { evidence: 0 }, { filler: 260 }, { evidence: 1 }, { filler: 310 }, { evidence: 2 }, { filler: 220 }, { evidence: 3 },
];
const ROW_H = 17;
const PAPER_TOP = 12;
const CARD_W = 164;
const CARD_H = 46;
const CARDS_TOP = 164;
// 글자 폭을 어림해 형광펜 길이로 쓴다(12px 글자, 한글은 약 11.5px, 숫자·공백은 더 좁다)
const evidenceWidth = (text: string) => Math.round([...text].reduce((sum, ch) => sum + (/[가-힣]/.test(ch) ? 11.6 : 6.4), 0)) + 8;

const CARD_DELAY = [0.3, 0.55, 0.8, 1.05]; // 카드가 갈라져 나오는 때(초)
const PAINT_DELAY = [1.6, 1.95, 2.3, 2.65]; // 형광펜이 칠해지는 때(초). 0.4초씩 칠하면 3.05초에 끝난다
// 카드가 나오기 시작하는 곳(원문 가운데 쪽)에서 자기 자리로 퍼지게 하는 시작 위치
const CARD_FROM = [{ dx: 60, dy: -78 }, { dx: -60, dy: -78 }, { dx: 60, dy: -40 }, { dx: -60, dy: -40 }];

export function WelcomeDemo() {
  return (
    <svg
      viewBox="0 0 344 264"
      className="h-auto w-full max-w-[420px] font-sans"
      role="img"
      aria-label="긴 공지가 마감, 할 일, 놓치면, 금지 카드 네 장으로 나뉘고, 원문의 근거 문장에 형광펜이 칠해져요"
    >
      <rect x="2" y="2" width="340" height={PAPER_TOP + ROWS.length * ROW_H + 10} rx="10" className="fill-surface stroke-line" strokeWidth="1" />
      {ROWS.map((row, index) => {
        const y = PAPER_TOP + 8 + index * ROW_H;
        if ("filler" in row) return <rect key={index} x="14" y={y - 5} width={row.filler} height="6" rx="3" className="fill-line-2" />;
        const card = DEMO_CARDS[row.evidence];
        return (
          <g key={index}>
            <rect
              x="10"
              y={y - 13}
              width={evidenceWidth(card.evidence)}
              height="17"
              rx="4"
              className="welcome-paint fill-lime"
              style={{ "--delay": `${PAINT_DELAY[row.evidence]}s` } as CSSProperties}
            />
            <text x="14" y={y} fontSize="12" className="fill-ink">
              {card.evidence}
            </text>
          </g>
        );
      })}
      {DEMO_CARDS.map((card, index) => {
        const x = 2 + (index % 2) * (CARD_W + 12);
        const y = CARDS_TOP + Math.floor(index / 2) * (CARD_H + 8);
        return (
          <g
            key={card.type}
            className="welcome-card"
            style={{ "--delay": `${CARD_DELAY[index]}s`, "--dx": `${CARD_FROM[index].dx}px`, "--dy": `${CARD_FROM[index].dy}px` } as CSSProperties}
          >
            <rect x={x} y={y} width={CARD_W} height={CARD_H} rx="10" className="fill-surface stroke-line" strokeWidth="1" />
            <rect x={x} y={y + 6} width="4" height={CARD_H - 12} rx="2" className={card.bar} />
            <text x={x + 16} y={y + 19} fontSize="12" fontWeight="700" className={card.text}>
              {card.label}
            </text>
            <text x={x + 16} y={y + 36} fontSize="13" fontWeight="600" className="fill-ink">
              {card.title}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
