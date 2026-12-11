# CLAUDE.md — 그래서 뭐 해? (SoWhat?)

이 파일은 Claude Code가 이 저장소에서 작업할 때 항상 따르는 규칙이다. 작업을 시작하기 전에 반드시 읽는다.

## 1. 프로젝트 한 줄 요약
긴 공지(텍스트·캡처·PDF·Word)를 추가하면 AI가 **마감 · 할 일 · 놓치면 · 금지** 항목을 **원문 근거와 함께** 뽑아 주고, 목록·달력·캘린더 동기화·챗봇(쭉이에게 묻기)으로 관리하는 웹 서비스.

- 상세 요구사항: `docs/PRD.md` (원본: `docs/PRD.pdf`)
- 디자인 규칙: `docs/DESIGN.md`
- 진행 상황: `docs/PROGRESS.md` (작업이 끝날 때마다 갱신)

## 2. 핵심 원칙: "AI는 찾고, 코드는 확인한다"
- AI 응답은 **절대 그대로 화면에 쓰지 않는다.** 반드시 Zod 스키마 검사 → 근거 검증(FR-10) → 날짜 검증(FR-09)을 거친다.
- 검증에 실패한 항목은 버리지 말고 `needsReview: true`로 표시한다.
- 링크는 원문에 실제로 있는 `http(s)` 주소만 표시한다(FR-35).
- 챗봇 화면의 카드는 AI 문장이 아니라 **저장된 데이터**로 그린다(FR-37).

## 3. 기술 스택
- Next.js (App Router) + TypeScript (strict) + Tailwind CSS
- AI: `@anthropic-ai/sdk` (모델명은 환경 변수 `ANTHROPIC_MODEL`)
- 검증: Zod / 날짜: date-fns + 시간대 Asia/Seoul 고정
- 저장: 게스트 = localStorage, 회원 = Supabase (Auth + Postgres + RLS)
- 캘린더: Google Calendar API, iCalendar(.ics) 생성
- 파일: unpdf(PDF), mammoth(.docx)
- 테스트: Vitest + Testing Library, Playwright
- 배포: Vercel

## 4. 명령어
```bash
npm run dev         # 개발 서버
npm run typecheck   # 타입 검사
npm run lint        # 린트
npm test            # 단위·통합 테스트 (Vitest)
npm run test:e2e    # E2E (Playwright)
npm run build       # 빌드
npm run eval        # 추출 정확도 평가 (실제 AI 호출, 비용 발생)
npm run eval:chat   # 챗봇 평가 (실제 AI 호출)
```
**작업 완료 조건:** `typecheck → lint → test → build`가 모두 통과해야 한다. 하나라도 실패하면 고치고 처음부터 다시 실행한다. E2E가 있는 기능은 `test:e2e`도 통과해야 한다.

## 5. 폴더 구조
```
app/                     # 화면과 API 라우트
  page.tsx               # 홈 (목록·달력)
  new/page.tsx           # 새 공지 + 분석 중
  notice/[id]/page.tsx   # 결과
  ask/page.tsx           # 쭉이에게 묻기
  settings/page.tsx      # 설정·캘린더 연결
  api/analyze/route.ts   # 분석 API
  api/chat/route.ts      # 챗봇 API
  api/calendar/*         # 구글 캘린더
  cal/[token]/route.ts   # 구독용 .ics 피드
components/              # UI 컴포넌트 (ui/, notice/, home/, chat/)
lib/
  core/                  # 순수 함수만 (React·fetch·localStorage 금지)
  ai/                    # prompt.ts, schema.ts, client.ts
  store/                 # NoticeRepository: local.ts, supabase.ts
  files/                 # pdf.ts, docx.ts
  calendar/              # google.ts, ics.ts
eval/                    # 평가 세트와 채점 스크립트
supabase/migrations/     # DB 스키마와 RLS
docs/                    # PRD, DESIGN, PROGRESS
```

## 6. 코딩 규칙
1. `lib/core`는 **순수 함수**만 둔다. 입력이 같으면 결과도 같아야 하며, 반드시 단위 테스트를 먼저 쓴다(TDD).
2. 비밀 값(`ANTHROPIC_API_KEY`, Supabase 서비스 키, 구글 토큰)은 서버 코드에서만 쓴다. `NEXT_PUBLIC_` 접두사를 붙이지 않는다.
3. 날짜 계산은 항상 `Asia/Seoul` 기준이다. `new Date()`를 직접 비교하지 말고 `lib/core/dates.ts` 함수를 쓴다.
4. 저장은 `NoticeRepository` 인터페이스로만 접근한다. 화면 코드는 게스트인지 회원인지 몰라도 되게 한다.
5. 외부 API(Claude, Supabase, Google)는 테스트에서 반드시 모의(mock)한다. 실제 호출은 `eval` 스크립트에서만 한다.
6. 사용자에게 보이는 문구는 **짧은 해요체**로 쓰고, 사용자를 탓하지 않는다(`docs/DESIGN.md` 6장).
7. 디자인은 `docs/DESIGN.md`의 토큰과 컴포넌트만 쓴다. 임의 색상 금지. 라임은 한 화면 면적의 10% 이하.
8. 접근성: 유형은 색과 함께 글자 라벨로도 구분하고, 모든 버튼은 키보드로 조작 가능하게 하며 아이콘 버튼에는 `aria-label`을 단다.
9. 타입 `any` 금지. 불가피하면 `unknown` 후 Zod로 좁힌다.

## 7. 작업 방식
- 큰 작업은 **먼저 계획을 보여 주고**, 승인을 받은 뒤 진행한다.
- PRD에 없는 기능을 임의로 추가하지 않는다. 필요해 보이면 제안만 한다.
- 기능 하나를 끝낼 때마다: 테스트 통과 확인 → `docs/PROGRESS.md`에 FR 번호와 상태 기록 → 커밋.
- 커밋 메시지: `feat(FR-10): 근거 검증 함수 추가`처럼 `type(FR-xx): 설명` 형식. type은 feat, fix, test, refactor, docs, chore, style.
- 막히면 같은 시도를 반복하지 말고, 무엇을 시도했고 왜 실패했는지 정리해서 묻는다.
- 4개 명령이 모두 통과하고 커밋에 .env·.env.local·키 형식 문자열이 없으면 확인 없이 main에 푸시한다. 강제 푸시는 하지 않는다.

## 8. 우선순위
Must(FR 대부분) → 배포 가능한 v1.0 → Should(챗봇·로그인·캘린더 동기화·PDF/Word·공유) → Could(알림·PWA).
앞 단계가 배포 가능한 상태가 되기 전에는 다음 단계를 시작하지 않는다.
