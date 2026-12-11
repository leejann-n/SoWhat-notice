# DESIGN.md — 그래서 뭐 해? 디자인 규칙

콘셉트: **"형광펜으로 줄 친 공지"** · 테마: **Ink & Lime**
깔끔하고 세련된 흑백 기반에, 라임 형광펜 하나만 포인트로 쓴다.

---

## 1. 색상 토큰 (app/globals.css의 @theme에 그대로 등록)

| 토큰 | 값 | 용도 |
|---|---|---|
| `ink` | `#111111` | 글자, 주요 버튼, "오늘 마감" 타일 |
| `ink-2` | `#45464A` | 보조 글자 |
| `muted` | `#8A8B90` | 설명 글자, 비활성 |
| `canvas` | `#F5F5F2` | 앱 배경 |
| `surface` | `#FFFFFF` | 카드, 패널 |
| `line` | `#E6E6E1` | 구분선, 카드 테두리 |
| `line-2` | `#D6D6D0` | 진한 테두리(버튼·칩·점선 상자처럼 글자가 함께 있는 것) |
| `field` | `#85868B` | **입력칸·체크박스·입력창의 경계**(흰 바탕 3.6:1, canvas 3.3:1) |
| `lime` | `#D4F75C` | 형광펜, 쭉이, 오늘 표시, 강조 숫자 |
| `lime-d` | `#9CC41A` | 라임 위 진한 요소, 막대 |
| `lime-s` | `#EEFBC4` | 라임 옅은 배경 |

**유형 색 (진한 / 옅은)**

| 유형 | 값 | 진한 | 옅은(하이라이트·라벨 배경) |
|---|---|---|---|
| 마감 | `deadline` | `#E5484D` | `#FFE4E2` (하이라이트 `#FFDCD8`) |
| 할 일 | `todo` | `#2F6FE0` | `#E3EDFF` (하이라이트 `#D3E3FF`) |
| 놓치면 | `risk` | `#C27C0E` | `#FFF3D1` (하이라이트 `#FFE7A6`) |
| 금지 | `dont` | `#7357D9` | `#EFEAFF` (하이라이트 `#E2D9FF`) |

규칙
- 라임은 **한 화면 면적의 10% 이하**. 버튼 배경에 라임을 쓰지 않는다(버튼은 ink).
- 유형은 반드시 **색 + 글자 라벨**로 함께 구분한다.

## 2. 글꼴
- Pretendard (웹 폰트, `next/font/local`로 자체 호스팅. 쓰는 글자·굵기만 남긴 서브셋이라 새 글자가 생기면 `npm run fonts`, QUALITY.md 2-1장)
- 크기: 화면 제목 24/800 · 섹션 18/700 · 카드 문장 15/600 · 본문·원문 15/400(줄 간격 1.8) · 보조 13/400 · D-day·시각 13/700(`tabular-nums`)

## 3. 모양
- 간격 4px 단위 (4·8·12·16·24·32)
- 모서리: 버튼은 알약형(999px), 입력 8px, 카드 10px, 칩 999px
- 카드: 흰 바탕, 1px `line` 테두리, **왼쪽 4px 유형 색 선**, 그림자 `0 3px 10px rgba(0,0,0,.04)`
- 아이콘: lucide-react (Calendar, CheckSquare, AlertTriangle, Ban, Link, MapPin 등)

## 4. 시그니처 요소 (브랜드)
1. **형광펜 하이라이트** — 근거 문장과 강조 단어. 살짝 기운 형광펜 모양
   ```css
   .marker { background: linear-gradient(100deg, transparent 0 2%, var(--mc) 3% 96%, transparent 97%);
             padding: 0 .35em; border-radius: .25em .6em .3em .7em;
             box-decoration-break: clone; -webkit-box-decoration-break: clone; }
   ```
   등장 시 왼쪽→오른쪽으로 칠해지는 애니메이션(0.4초, `background-size` 0→100%).
2. **D-day 도장** — `rotate(-7deg)`, 1.5px 테두리, 굵은 글자
   - D-DAY·지남: `ink` 배경 + `lime` 글자
   - D-1 ~ D-3: `deadline` 테두리·글자
   - D-4 이상: 회색 테두리·글자
   - 완료 체크 시 도장이 "쾅" 찍히는 효과(scale 1.4→1, 150ms)
3. **메모지 공지 카드** — 위쪽 가운데에 라임 테이프(`rgba(205,240,70,.75)`, 44×12px, -3°), 카드 ±1° 기울임, 아래에 진행률 막대
4. **줄노트 원문** — 원문 패널과 입력란
   ```css
   .ruled { background-image: repeating-linear-gradient(transparent 0 calc(1.9em - 1px), #EBEBE6 calc(1.9em - 1px) 1.9em);
            line-height: 1.9em; border-left: 2px solid #F5B5AE; }
   ```

## 5. 마스코트 "쭉이"
형광펜을 그을 때 나는 소리 "쭉~"에서 온 이름. 라임색 형광펜 캐릭터.
쓰는 곳: 빈 상태, 분석 중(좌우로 움직이며 줄 긋기, 1.2초 반복), 로그인, 챗봇 아바타, 파비콘·PWA 아이콘.

`components/ui/Mascot.tsx`에 아래 SVG를 그대로 쓴다 (`size` prop으로 width 지정, 높이는 2/3).
```svg
<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg">
  <path d="M4 66 Q18 58 34 56" stroke="#E9FBA8" stroke-width="11" stroke-linecap="round" fill="none"/>
  <g transform="rotate(-30 70 40)">
    <rect x="46" y="21" width="52" height="28" rx="10" fill="#D4F75C"/>
    <rect x="90" y="20" width="22" height="30" rx="8" fill="#111111"/>
    <rect x="93" y="24" width="4" height="22" rx="2" fill="#3A3A3A"/>
    <path d="M47 27 L37 30.5 L37 39.5 L47 43 Z" fill="#111111"/>
    <rect x="30" y="31" width="8" height="8" rx="2" fill="#A9D42A"/>
    <circle cx="61" cy="32" r="3.2" fill="#111111"/><circle cx="75" cy="32" r="3.2" fill="#111111"/>
    <circle cx="62" cy="31" r="1" fill="#fff"/><circle cx="76" cy="31" r="1" fill="#fff"/>
    <path d="M63 38.5 Q68 43 73 38.5" stroke="#111111" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <ellipse cx="56" cy="38" rx="3" ry="1.8" fill="#FFB8B0"/><ellipse cx="80" cy="38" rx="3" ry="1.8" fill="#FFB8B0"/>
  </g>
</svg>
```

## 6. 문구 원칙 (UX 라이팅)
| 원칙 | 좋은 예 | 피할 예 |
|---|---|---|
| 짧은 해요체 | 저장했어요 | 저장이 성공적으로 완료되었습니다 |
| 탓하지 않기 | 글자를 찾지 못했어요. 더 선명한 캡처를 올려 주세요 | 잘못된 이미지입니다 |
| 다음 행동 알려 주기 | 시간이 오래 걸렸어요. 공지를 나눠서 추가해 보세요 | 오류 504 |
| AI 과장 금지 | 쭉이가 찾은 할 일이에요. 근거를 눌러 확인해 보세요 | AI가 완벽하게 정리했어요! |

주요 용어: 입력 = **추가하기**(메뉴·버튼 이름은 **새 공지**), 입력 버튼 = **＋ 새 공지**, 분석 실행 = **쭉 정리하기**, 저장된 공지 목록 = **내 공지**, 챗봇 = **쭉이에게 묻기**.

홈 인사(상황별): "재은님, 오늘 끝낼 일이 2개 남았어요" / "오늘은 여유로운 날이에요" / "이번 주 다 끝냈어요! 👏"

## 7. 컴포넌트 목록 (`components/ui`)
Button(primary=ink / line / text), Chip, SegmentedControl, ItemCard, Stamp(D-day), TypeLabel, Marker, NoteCard, ProgressBar, Ring(완료율), Tile(요약), Toast(되돌리기 포함), BottomSheet, SidePanel, Mascot, Skeleton, EmptyState

## 8. 반응형
- 640px 미만: 1단. 결과 화면은 [할 일 | 원문] 탭, 메모는 바텀 시트, 하단 탭바 [홈 · 새 공지 · 묻기 · 설정], 달력은 주간 줄로 시작
- 640px 이상: 2단. 결과는 원문 52% | 카드, 메모는 오른쪽 패널(380px), 상단 탭
- "동작 줄이기"(`prefers-reduced-motion`)가 켜져 있으면 모든 애니메이션 끔

## 접근성 보정: 글자 색 (v1.0 점검)

본문 글자 대비 4.5:1 이상(PRD 14장)을 맞추려고 글자용 색을 따로 둔다. 선·테두리·배경은 위 표의 색 그대로다.

| 용도 | 토큰 | 값 | 흰 바탕 대비 |
|---|---|---|---|
| 설명 글자 (`muted`) | `muted` | `#6B6C72` (기존 `#8A8B90`은 3.4:1) | 5.2:1 |
| 마감 글자 | `deadline-t` | `#C7292F` | 5.6:1 |
| 할 일 글자 | `todo-t` | `#2557C0` | 6.6:1 |
| 놓치면 글자 | `risk-t` | `#8F5A00` | 5.8:1 |
| 금지 글자 | `dont-t` | `#6046C4` | 6.6:1 |

글자에는 `text-deadline-t`처럼 `-t` 토큰을 쓰고, `text-deadline`은 쓰지 않는다.

## 접근성 보정: 입력 요소 경계 (QUALITY C1)

WCAG 1.4.11은 입력칸·체크박스처럼 "어디가 누르는 곳인지"를 경계로만 알려 주는 요소에 인접 색과 3:1 이상을 요구한다. `line-2`(`#D6D6D0`)는 흰 바탕에서 1.46:1이라 여기에는 쓰지 않는다.

| 용도 | 토큰 | 흰 바탕 | canvas |
|---|---|---|---|
| 텍스트 입력·텍스트 영역·체크박스(체크 전)·업로드 상자·질문 입력창 경계 | `field` `#85868B` | 3.6:1 | 3.3:1 |

글자가 함께 있는 버튼·칩의 테두리는 글자로 알아볼 수 있어서 `line-2`를 그대로 쓴다. 체크한 체크박스는 `ink`(검정) 경계라 이미 통과한다.
