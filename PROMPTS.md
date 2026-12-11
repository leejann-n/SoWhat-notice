# 그래서 뭐 해? — Claude Code 프롬프트 모음

> **메모(D53):** D53 이후 "던지기"는 "새 공지/추가하기"로 바뀌었습니다. 이 문서는 과거 작업 지시 기록이라 본문은 당시 표현 그대로 둡니다.

단계별로 Claude Code에 그대로 붙여 넣어 쓰는 프롬프트입니다. 위에서부터 순서대로 진행하세요.

---

## 사용법

**준비물 (STEP 0 전에)**
1. GitHub 저장소 `sowhat` 생성 후 클론
2. 저장소 루트에 이 키트의 파일 배치
   ```
   sowhat/
   ├─ CLAUDE.md
   ├─ PROMPTS.md          ← 이 파일 (참고용)
   └─ docs/
      ├─ DESIGN.md
      └─ PRD.pdf          ← 제출한 PRD PDF (파일명을 PRD.pdf로)
   ```
3. Anthropic API 키 준비 (Supabase·구글 키는 STEP 10 이후에 필요)

**진행 규칙**
- 한 STEP이 끝나면 **직접 화면을 열어 확인**하고, 문제가 없을 때 다음 STEP으로 넘어갑니다.
- 큰 STEP은 Claude Code의 **Plan 모드**(Shift+Tab)로 계획부터 받고 승인하세요.
- 한 STEP이 길어져 대화가 무거워지면 `/clear` 후 다음 STEP을 시작하세요. 맥락은 `CLAUDE.md`, `docs/PRD.md`, `docs/PROGRESS.md`가 이어 줍니다.
- 시간이 부족하면 **STEP 9(v1.0 배포)까지만 해도 완성된 제품**입니다. Should 단계는 순서대로 가능한 만큼 진행하세요.

**전체 순서**

| 단계 | 내용 | FR | 우선 |
|---|---|---|---|
| STEP 0 | 프로젝트 세팅 · 하네스 · PRD.md | — | Must |
| STEP 1 | 핵심 순수 함수 + 단위 테스트 | 08·09·10·11·18·19·35 일부 | Must |
| STEP 2 | 게스트 저장소 | 24·28 | Must |
| STEP 3 | AI 분석 API | 01·02·04~07·12·13 | Must |
| STEP 4 | 평가 세트 · 채점 스크립트 | 34 | Must |
| STEP 5 | 디자인 시스템 · 공통 컴포넌트 | DESIGN.md | Must |
| STEP 6 | 던지기 · 분석 중 화면 | 01·02·04·13·23 | Must |
| STEP 7 | 결과 화면 · 할 일 메모 | 14~17·35 | Must |
| STEP 8 | 홈 (목록 · 달력) | 18~23 | Must |
| STEP 9 | 캘린더 한 번 추가 · E2E · v1.0 배포 | 29 | Must |
| STEP 10 | 로그인 · 클라우드 저장 | 25~28 | Should |
| STEP 11 | 구글 캘린더 동기화 · 구독 | 30·31 | Should |
| STEP 12 | PDF · Word 입력 | 03 | Should |
| STEP 13 | 쭉이에게 묻기 (챗봇) | 36·37 | Should |
| STEP 14 | 공유 링크 | 32 | Should |
| STEP 15 | 마무리 · README · 데모 준비 | — | Must |
| 부록 | 버그 수정 · 리뷰 · 프롬프트 개선 프롬프트 | — | — |

---

## STEP 0. 프로젝트 세팅 · 하네스 · PRD.md

```
너는 이 프로젝트의 개발을 맡은 시니어 풀스택 개발자야.
먼저 CLAUDE.md와 docs/DESIGN.md를 읽고, docs/PRD.pdf를 처음부터 끝까지 읽어 줘.

[목표] 개발을 시작할 수 있는 기반(하네스)을 만든다.

[할 일]
1. docs/PRD.pdf의 내용을 개발용 마크다운 docs/PRD.md로 정리해 줘. 다음을 빠짐없이 포함해:
   - 서비스 요약, 항목 유형 4가지 정의(마감·할 일·놓치면·금지)
   - 화면 목록과 화면별 구성 요소(7장)
   - 데이터 모델(Notice, Item, memo, DB 테이블)과 API 명세(/api/analyze, /api/chat)
   - AI 추출 파이프라인과 프롬프트 규칙(12장)
   - FR-01 ~ FR-37 전체: 각 FR의 우선순위, 규칙, 예외, "확인" 문장(= 테스트 기준)
   - 비기능 요구사항, 예시 공지 A·B 원문과 기대 결과
   요약하지 말고, 규칙과 숫자(글자 수 제한, 시간, 개수)를 그대로 옮겨.
2. docs/PROGRESS.md를 만들어 FR-01~37을 표로 정리해 (열: FR, 이름, 우선순위, 상태[대기/진행/완료], 메모). 모두 "대기".
3. Next.js(App Router, TypeScript strict, Tailwind, ESLint, src 폴더 없이) 프로젝트를 현재 폴더에 생성해.
4. 패키지 설치: zod, date-fns, @date-fns/tz, nanoid, @anthropic-ai/sdk, lucide-react, clsx
   개발용: vitest, @vitest/coverage-v8, @testing-library/react, @testing-library/jest-dom, jsdom, @playwright/test
5. package.json 스크립트: dev, build, start, lint, typecheck(tsc --noEmit), test(vitest run), test:watch, test:e2e(playwright test), eval, eval:chat(아직 빈 스크립트여도 됨)
6. vitest 설정(jsdom, @ 경로 별칭), playwright 설정(1280x800, 390x844 두 프로젝트, baseURL localhost:3000)
7. CLAUDE.md 5장의 폴더 구조대로 빈 폴더와 index 파일 생성
8. .env.example 작성: ANTHROPIC_API_KEY, ANTHROPIC_MODEL=claude-sonnet-5-5, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TOKEN_ENCRYPTION_KEY, CRON_SECRET
   .gitignore에 .env*.local 포함 확인
9. 샘플 테스트 1개를 만들어 typecheck → lint → test → build가 모두 통과하는지 확인

[완료 조건]
- 위 4개 명령이 모두 통과
- docs/PRD.md에 FR-01~37이 모두 들어 있음 (개수 세어서 보고)
- 커밋: "chore: 프로젝트 세팅과 하네스 구성"

먼저 진행 계획을 짧게 보여 주고, 내가 승인하면 시작해.
```

> 확인: `docs/PRD.md`를 열어 FR 개수와 예시 공지가 맞는지 직접 훑어보세요. 이 파일이 이후 모든 작업의 기준이 됩니다.

---

## STEP 1. 핵심 순수 함수 + 단위 테스트 (TDD)

```
docs/PRD.md의 11장(데이터 모델), 12장(AI 파이프라인), FR-08·09·10·11·18·19·35를 읽어 줘.

[목표] lib/core에 서비스의 "확인하는 코드"를 순수 함수로 만든다. 반드시 테스트를 먼저 쓰고(TDD), 테스트가 실패하는 걸 확인한 뒤 구현해.

[만들 것]
1. lib/core/types.ts — ItemType, Notice, Item, Evidence, Due, Memo 타입 (PRD 11장 그대로)
2. lib/ai/schema.ts — AI 응답용 Zod 스키마 (is_notice, title, items[], 각 item: type, text, detail?, due_raw?, due_date?, due_time?, quote, confidence, memo{links[], facts[]})
3. lib/core/normalize.ts — 입력 정리 (연속 공백 → 1개, 3줄 이상 빈 줄 → 2줄)
4. lib/core/evidence.ts — findEvidence(rawText, quote) (FR-10)
   - 1차: 정확히 일치하는 위치
   - 2차: 공백·따옴표(“ ” ‘ ’ → " ')·문장부호 차이를 무시하고 찾은 뒤 "원래 텍스트 기준 위치"로 환산
   - 여러 번 나오면 첫 위치, 실패하면 null
5. lib/core/dates.ts — Asia/Seoul 고정 (FR-09)
   - todayInSeoul(), resolveRelative(expr, noticeDate): 오늘·내일·모레·N일 후·이번 주/다음 주 X요일 (주는 월요일 시작)
   - validateDue(dueRaw, dueDate, noticeDate): 실제 날짜인지, 원문 요일 "(수)"와 일치하는지, 공지 날짜 -7일~+365일 범위인지
   - 연도 없는 날짜가 공지 날짜보다 30일 넘게 과거면 다음 해로
   - 시간 변환: 오후 3시→15:00, 정오→12:00, 자정→그날 23:59
6. lib/core/classify.ts — 유형 보정 (FR-08): 일시 있는 todo→deadline, 일시 없는 deadline→todo+needsReview, risk/dont의 일시 제거
7. lib/core/dedupe.ts — 같은 유형이고 근거가 같거나 문장 유사도 0.85 이상이면 합치기
8. lib/core/review.ts — needsReview 판정 (FR-11): low 확신, 근거 실패, 날짜 실패, 글자 수 초과(text 60, detail 100), 유형 보정
9. lib/core/links.ts — 메모 링크 검증 (FR-35): 원문에 실제로 있는 http(s) 주소만 통과, javascript: 등 차단
   facts 검증: 값의 숫자·고유명사가 원문에 없으면 제외
10. lib/core/sort.ts — 통합 목록 정렬 (FR-18): 지난 마감(미완료) → 임박순 → 마감 없는 할 일(최근 공지순) → 놓치면·금지 → 완료
11. lib/core/dday.ts — D-day 계산과 도장 종류 (FR-19): "D-DAY"(+시각) / "지남" / "D-n", 종류 hot·warn·gray
12. lib/core/pipeline.ts — 위 함수를 묶은 postProcess(aiResult, rawText, noticeDate): Item[] 

[반드시 포함할 테스트 케이스] (PRD의 "확인" 문장 그대로)
- 날짜: 공지 날짜 2026-12-09(수) 기준 "내일"→2026-12-10, "이번 주 금요일"→12-11, "다음 주 화요일"→12-15, "1월 5일"→2027-01-05, "12월 9일(목)"→요일 불일치로 needsReview
- D-day: 12/9 23:00 기준 12/10 마감은 D-1, 12/9 13:00 기준 12/9 12:30 마감은 "지남"
- 근거: 정확히 일치 / 공백만 다름 / 따옴표 모양만 다름 → 위치 찾음, 원문에 없는 문장 → null
- 링크: 원문에 없는 주소, javascript: 주소 → 제외
- 정렬: 섞인 입력 10개 → 위 순서
- 예시 공지 A의 기대 AI 응답(모의 JSON)을 postProcess에 넣으면 마감1·할 일3·놓치면1·금지1, 모두 근거 위치가 있음

[완료 조건]
- typecheck → lint → test → build 통과, lib/core 커버리지 90% 이상 (npx vitest run --coverage로 보고)
- docs/PROGRESS.md에서 해당 FR을 "진행"으로 (화면 연결 전이므로 완료 아님)
- 커밋: "feat(core): 근거·날짜·정렬 등 핵심 순수 함수와 테스트"
```

---

## STEP 2. 게스트 저장소

```
docs/PRD.md의 FR-24, FR-28과 11장 "저장 규칙(게스트)"를 읽어 줘.

[목표] 로그인 없이 쓰는 저장소를 만든다. 나중에 Supabase 구현을 끼워 넣을 수 있게 인터페이스부터 정의한다.

[만들 것]
1. lib/store/repository.ts — NoticeRepository 인터페이스
   list(), get(id), save(notice), update(id, patch), remove(id), updateItem(noticeId, itemId, patch), clearAll()
   모두 Promise를 반환 (Supabase와 같은 모양)
2. lib/store/local.ts — localStorage 구현
   - 키: sowhat:v1:notices (Notice[]), sowhat:v1:prefs (필터·보기 상태)
   - 읽을 때 Zod 검사, 깨진 데이터는 sowhat:backup으로 옮기고 빈 배열로 시작 + 안내용 플래그 반환
   - 최대 100개, QuotaExceededError → 사용자용 오류("저장 공간이 부족해요. 오래된 공지를 지워 주세요")
   - 다른 탭 변경은 storage 이벤트로 구독할 수 있게 subscribe(callback) 제공
3. lib/store/index.ts — 현재는 항상 local 구현을 돌려주는 getRepository()
4. React에서 쓰기 위한 훅: hooks/useNotices.ts (목록, 저장, 수정, 삭제, 완료 토글, 되돌리기용 마지막 삭제 보관)
5. clearAll(): sowhat: 로 시작하는 키 전부 삭제 (FR-28)

[테스트]
- 저장→읽기 왕복 결과가 같음
- 깨진 JSON을 넣어도 예외 없이 빈 목록 + 백업 키 생성
- 101번째 저장 시 동작
- 삭제 후 되돌리기

[완료 조건] 4개 명령 통과, PROGRESS 갱신, 커밋 "feat(FR-24): 게스트 저장소와 NoticeRepository"
```

---

## STEP 3. AI 분석 API

```
docs/PRD.md의 12장 전체, API 명세(/api/analyze), FR-01·02·04·05·06·07·12·13을 읽어 줘.

[목표] 텍스트와 이미지를 받아 검증된 항목 목록을 돌려주는 /api/analyze를 만든다.

[만들 것]
1. lib/ai/prompt.ts — 추출용 시스템 프롬프트
   - PRD 12장의 "AI에게 주는 규칙"을 빠짐없이 반영 (원문에 없는 내용 금지, 행동 하나당 한 줄 60자, quote는 글자 그대로 최대 2문장, 유형 기준, due_raw + due_date/due_time, 자정=23:59, 링크와 장소·금액·제출처는 memo로, 확신 없으면 low, 공지가 아니면 is_notice false)
   - 공지 날짜(noticeDate)와 요일을 함께 전달
   - 예시 1개(few-shot): 예시 공지 A와 기대 출력
2. lib/ai/client.ts — Anthropic SDK 래퍼
   - extract(rawText, noticeDate): tool use로 JSON 스키마를 강제 (도구 이름 save_items, 입력 스키마 = lib/ai/schema.ts를 JSON Schema로 변환)
   - transcribe(images): 이미지 속 글자를 "요약·수정 없이 그대로" 받아 적기, 여러 장은 '---'로 연결
   - 모델: process.env.ANTHROPIC_MODEL, 최대 응답 토큰 2000, 타임아웃 45초
3. app/api/analyze/route.ts
   - multipart/form-data: text | images(1~3장) 중 정확히 하나 + noticeDate (file은 STEP 12에서 추가)
   - 서버 검증 (FR-05): 텍스트 20~5,000자, 이미지 PNG/JPG/WEBP·장당 10MB, 위반 시 400 INVALID_INPUT / 413 TOO_LARGE
   - 호출 제한: IP당 분당 5회·하루 50회 (메모리 기반 간단 구현, 429 RATE_LIMITED + 남은 초)
   - 응답은 NDJSON 스트림: {stage:"read"} → {stage:"extract"} → {stage:"verify"} → {stage:"done", result:{rawText, title, items, isNotice}}
   - 이미지: transcribe 결과가 50자 미만이면 422 NO_TEXT_FOUND
   - AI 오류·스키마 실패 시 1회 자동 재시도, 최종 실패 502 AI_FAILED / 504 AI_TIMEOUT
   - 결과는 반드시 lib/core/pipeline.ts의 postProcess를 거친 Item[] 
   - 로그에는 본문 대신 글자 수·처리 시간·성공 여부만
4. 브라우저 쪽 이미지 축소 유틸: lib/client/resizeImage.ts (긴 변 2000px, JPEG)

[테스트 — AI는 반드시 모의(mock)]
- 정상: 예시 A 모의 응답 → 6개 항목, 스트림 단계 순서
- 입력 오류 각각의 상태 코드
- AI 2회 연속 실패 → 502, 첫 번째만 실패 → 성공(재시도)
- 6번째 요청 → 429

[완료 조건]
- 4개 명령 통과
- 실제 키로 수동 확인: 예시 A를 curl로 보내 결과 JSON을 보여 줘 (항목 수, 유형, 근거 위치)
- 커밋 "feat(FR-07): 분석 API와 추출 프롬프트"
```

---

## STEP 4. 평가 세트 · 채점 스크립트

> 이 단계 전에 **실제 공지 20건**(텍스트 15, 캡처 이미지 5)을 모아 `eval/notices/`에 넣어 두세요. 교육 과정·동아리·학교 가정통신문·회사 공지 등 다양하게, 이름·연락처는 가리고 넣으세요.

```
docs/PRD.md의 FR-34와 16장(테스트와 품질 기준)을 읽어 줘.

[목표] 추출 품질을 숫자로 측정하는 평가 도구를 만든다. 이 숫자가 면접에서 쓸 핵심 근거다.

[할 일]
1. eval/notices/에 있는 공지 파일 목록을 확인하고, 각각에 대한 정답 초안 eval/answers/{이름}.json을 만들어 줘.
   형식: { noticeDate, items:[{type, text, due_date?, due_time?, quote}] }
   ※ 정답 초안은 네가 만들되, 내가 직접 검토·수정할 거야. 파일마다 "검토 필요" 표시를 남겨.
2. eval/run.ts (npm run eval)
   - 각 공지를 실제 분석 파이프라인(transcribe → extract → postProcess)에 통과
   - 매칭 기준: 같은 유형 + (근거 구간 50% 이상 겹침 또는 문장 유사도 0.6 이상)
   - 지표: 재현율, 정밀도, 날짜 정확도(분 단위 일치), 유형 정확도, 근거 검증 통과율
   - 공지별 표 + 전체 요약 출력, 목표치(재현율 85%, 정밀도 80%, 날짜 90%, 유형 80%) 통과 여부 표시
   - 결과를 eval/results/{YYYY-MM-DD-HHmm}.json으로 저장
   - 공지별 놓친 항목·틀린 항목을 eval/results/latest-errors.md로 정리 (프롬프트 개선용)
3. README에 붙일 "평가 이력" 표 템플릿을 docs/EVAL.md로 만들어 (회차, 날짜, 변경 내용, 재현율, 정밀도, 날짜, 유형)

[완료 조건]
- npm run eval이 끝까지 돌고 1회차 결과를 docs/EVAL.md에 기록
- 커밋 "feat(FR-34): 평가 세트와 채점 스크립트"
```

> 정답 JSON은 꼭 직접 검토하세요. 정답이 틀리면 점수도 의미가 없어집니다.

**프롬프트 개선 루프 (점수가 목표에 못 미치면 반복)**
```
eval/results/latest-errors.md를 읽고, 놓치거나 틀린 항목의 공통 패턴을 3가지 이내로 분석해 줘.
그다음 lib/ai/prompt.ts를 패턴별로 최소한만 수정하고 npm run eval을 다시 돌려.
수정 전후 지표를 docs/EVAL.md에 새 회차로 기록하고, 어떤 수정이 어떤 지표를 바꿨는지 한 줄씩 적어 줘.
점수가 오히려 떨어진 수정은 되돌려.
```

---

## STEP 5. 디자인 시스템 · 공통 컴포넌트

```
docs/DESIGN.md를 처음부터 끝까지 읽어 줘. 이 문서가 디자인의 유일한 기준이야.

[목표] 모든 화면에서 쓸 디자인 토큰과 공통 컴포넌트를 만든다.

[할 일]
1. tailwind 설정에 DESIGN.md 1장 색상 토큰 전부 등록 (ink, ink-2, muted, canvas, surface, line, line-2, lime, lime-d, lime-s, 유형 4종의 진한/옅은/하이라이트)
2. Pretendard 웹 폰트 적용, 숫자는 tabular-nums 유틸
3. 전역 CSS: .marker(형광펜, 칠해지는 애니메이션), .ruled(줄노트), prefers-reduced-motion 대응
4. components/ui에 DESIGN.md 7장 컴포넌트 전부 구현
   - Stamp: kind(hot/warn/gray), -7도 회전, 완료 시 "쾅" 효과
   - ItemCard: 체크박스 | 문장+보조 정보 | 도장, 왼쪽 유형 색 선, needsReview면 "확인 필요" 라벨, 놓치면·금지는 체크박스 대신 TypeLabel
   - NoteCard: 라임 테이프, ±1도 기울임, 진행률 막대
   - Mascot: DESIGN.md 5장 SVG 그대로, size prop, animate prop(좌우로 움직이며 줄 긋기)
   - Toast: 메시지 + [되돌리기] 액션, 5초 후 사라짐
   - BottomSheet / SidePanel: ESC·바깥 클릭·아래로 쓸기로 닫기, 포커스 가두기
5. app/dev/ui/page.tsx — 모든 컴포넌트를 한 화면에서 보는 쇼케이스 페이지 (개발 환경에서만 접근)

[완료 조건]
- /dev/ui에서 모든 컴포넌트가 데스크톱(1280)·모바일(390)에서 깨지지 않음 → Playwright로 두 크기 스크린샷을 찍어 확인하고 이상한 곳을 고쳐
- 4개 명령 통과, 커밋 "style: Ink & Lime 디자인 시스템과 공통 컴포넌트"
```

---

## STEP 6. 던지기 · 분석 중 화면

```
docs/PRD.md의 7.3(던지기), 7.4(분석 중·빈 상태), FR-01·02·04·13·23을 읽어 줘.
디자인은 docs/DESIGN.md를 따르고 STEP 5의 컴포넌트만 써.

[목표] 공지를 던지고 분석이 끝나기까지의 화면을 만든다.

[만들 것] app/new/page.tsx
1. 제목 "쭉이에게 무엇을 던질까요?" (던질까요?에 라임 형광펜)
2. SegmentedControl [텍스트 | 이미지 | PDF·Word] — PDF·Word 탭은 "곧 지원돼요" 상태로 두기(STEP 12)
3. 텍스트: 줄노트 입력란, 자동 포커스, 20~5,000자, 글자 수 표시, 붙여넣기 시 서식 제거, Ctrl/⌘+Enter
4. 이미지: 드래그 앤 드롭·파일 선택·Ctrl/⌘+V, 1~3장 미리보기(번호, ✕ 삭제), 형식·크기 오류 문구 (FR-02)
5. 공지 날짜 칩 "📅 12/9(수) 기준" → 날짜 선택기, 기본값 서울 오늘 (FR-04)
6. [쭉 정리하기 →] 버튼: 20자 미만이면 비활성
7. 하단 안내: "🔒 입력한 공지는 분석을 위해 AI에 전송돼요. 로그인하지 않으면 이 브라우저에만 저장돼요."
8. "예시 공지 넣기" 링크 → 예시 B(PRD 부록) 채우기. 예시 B는 "내일", "오늘 밤 11시"처럼 상대 날짜라 언제 열어도 D-day가 의미 있음
9. 분석 중 화면 (FR-13): 쭉이 애니메이션 + "쭉이가 중요한 곳에 줄 치는 중…" + 3단계 표시(글자 읽기 → 할 일 찾기 → 근거 확인, NDJSON stage 이벤트로 진행) + 스켈레톤 카드 + [취소](AbortController)
   20초 경과 시 "조금 오래 걸리고 있어요"
10. 오류 처리 (FR-12): 상태 코드별 문구, [다시 시도], 입력 내용 보존
11. 성공하면 결과를 임시 상태로 들고 /notice/[임시 id]로 이동 (저장은 결과 화면에서)

[테스트]
- 통합: 19자 비활성, 5,001자째 입력 안 됨, 4번째 이미지 거부, API 모의 실패 시 입력 유지
- E2E: 예시 공지 넣기 → 쭉 정리하기 → (API 모의) 결과 화면 이동

[완료 조건] 4개 명령 + test:e2e 통과, PROGRESS 갱신, 커밋 "feat(FR-01): 던지기와 분석 중 화면"
```

---

## STEP 7. 결과 화면 · 할 일 메모

```
docs/PRD.md의 7.5(결과), 7.6(할 일 메모), FR-14·15·16·17·35를 읽어 줘. 이 화면이 서비스의 핵심이야. 디테일까지 신경 써 줘.

[만들 것] app/notice/[id]/page.tsx
1. 헤더: ← 홈, 제목(✎ 수정, 40자), "확인 필요 N" 라벨, [📅 캘린더](STEP 9), [공유](STEP 14 전까지 숨김), [저장]
2. 데스크톱(≥640px) 2단: 왼쪽 줄노트 원문(52%, 독립 스크롤, "원문 · 12/9(수) 기준"), 오른쪽 카드 목록
   모바일(<640px): [할 일 N | 원문] 탭
   이미지 입력이면 원문 위에 "이미지에서 읽은 글자예요" 안내
3. 원문 하이라이트 (FR-15): evidence 구간을 유형별 형광펜(.marker)으로, 겹치면 먼저 시작하는 항목 색
   - 카드 클릭 → 원문 위치로 부드럽게 스크롤 + 1.5초 강조 (모바일은 원문 탭으로 전환 후)
   - 하이라이트 클릭 → 해당 카드로 스크롤 + 강조
   - 근거 없는 카드는 "근거를 찾지 못했어요"
4. 카드 그룹: 마감 → 할 일 → 놓치면 → 금지, 그룹 제목에 개수, 빈 그룹 숨김
5. 편집 (FR-16): ✎ 인라인 편집(유형·문장·detail·일시), ✕ 삭제 + 5초 되돌리기, [+ 항목 직접 추가], 확인 필요 [맞아요]
6. 저장 (FR-17): [저장] → repository.save → 홈 이동 + "저장했어요" 토스트. 저장된 공지는 수정 시 0.5초 뒤 자동 저장. 저장 전 이탈 시 확인
7. 할 일 메모 (FR-35): 카드 본문 클릭 시 메모 열기 (체크박스·✎·✕ 클릭은 제외)
   - 데스크톱: 오른쪽 SidePanel 380px / 모바일: BottomSheet 70%
   - 구성: 요약(유형 라벨·문장·일시·출처·도장) → 🔗 링크(이름·주소·[열기][복사], 새 탭 rel=noopener) → 📌 핵심 정보(이름:값 표) → ❝ 원문 근거 + [원문에서 보기] → ✏️ 내 메모(500자, 0.5초 자동 저장) → [✓ 완료] [📅 캘린더]
   - 링크·정보가 없으면 해당 칸 숨김

[테스트]
- E2E(두 크기): 예시 A 결과(모의)에서 6개 카드가 유형 순서대로, "제목 형식" 카드 클릭 시 해당 원문이 화면 안에 보이고 강조 클래스, 반대 방향도
- E2E: 예시 B의 "특강 신청" 메모에 구글폼 링크 1개, 정보 4개
- 통합: 수정·삭제·되돌리기·추가가 저장 데이터에 반영, 새로고침 후 유지

[완료 조건] 4개 명령 + test:e2e 통과, 두 크기 스크린샷으로 DESIGN.md와 비교 후 어긋난 곳 수정, PROGRESS 갱신, 커밋 "feat(FR-15): 결과 화면, 근거 하이라이트, 할 일 메모"
```

---

## STEP 8. 홈 (목록 · 달력)

```
docs/PRD.md의 7.1(홈 목록), 7.2(달력), 7.4(빈 상태), FR-18~23을 읽어 줘.

[만들 것] app/page.tsx
1. 상단: 로고(뭐 해에 라임 형광펜), 탭 [홈 · 쭉이에게 묻기 · 설정](묻기·설정은 STEP 10·13 전까지 "준비 중"), [＋ 던지기], (로그인 버튼은 STEP 10에서)
   모바일: 하단 탭바 [홈 · 던지기 · 묻기 · 설정]
2. 인사 + 쭉이: 남은 일 수에 따라 "재은님, 오늘 끝낼 일이 2개 남았어요" / "오늘은 여유로운 날이에요" / "이번 주 다 끝냈어요! 👏" (게스트는 이름 없이)
3. 요약 타일 3개: 오늘 마감(ink 배경, lime 큰 숫자, 다음 마감 시각) / 이번 주 마감(요일별 막대, 오늘 굵게) / 완료율(Ring + n/m)
4. [☰ 목록 | ▦ 달력] 전환 (마지막 선택 sowhat:v1:prefs에 저장) + 필터 칩(전체·마감·할 일·놓치면·금지·완료 숨기기)
5. 목록 보기: lib/core/sort.ts 순서, ItemCard + 출처 공지 제목 + 도장, 체크 시 도장 효과 후 아래로 이동 (FR-18·19·20)
   오른쪽(데스크톱)/아래(모바일): "던진 공지 N" NoteCard 목록, 메뉴 [삭제] → 확인 → 5초 되돌리기 (FR-22)
6. 달력 보기 (FR-21): 월간, 월요일 시작, 서울 기준, 오늘은 ink 원+lime 숫자, 날짜 칸에 마감 막대(제목+시각, 최대 2개, "+N"), 완료는 회색 취소선, 날짜 클릭 시 아래에 그날 목록(완료 체크 가능), ‹ › 와 [오늘]
   모바일: 이번 주 한 줄로 시작, 아래로 당기면 월간 펼침, 좌우 스와이프
7. 빈 상태 (FR-23): 공지 0개면 쭉이 + "긴 공지는 쭉이한테 맡기고, 해야 할 것만 보세요" + [예시 공지로 체험하기](예시 B가 채워진 /new) + [＋ 내 공지 던지기]
   예시 분석이 실패하면 미리 저장한 예시 결과(fixtures)를 "예시 결과예요" 표시와 함께 보여 줌
8. 맨 아래 [모든 데이터 지우기] → "지우기" 입력 확인 → clearAll (FR-28)
9. 카드를 누르면 STEP 7의 할 일 메모를 홈에서도 열 수 있게

[테스트]
- E2E: 새 브라우저 → 빈 상태 → 예시 체험 → 결과 → 저장 → 홈에 카드 표시 (30초 이내)
- E2E: 12/9에 마감 2개, 12/10에 1개를 저장하면 달력 칸에 막대, 12/9 클릭 시 2개 목록 (시계는 2026-12-09로 고정)
- 통합: 홈 체크가 결과 화면에도 반영, 새로고침 후 유지, 공지 삭제 시 통합 목록에서도 제거·되돌리기

[완료 조건] 4개 명령 + test:e2e 통과, 스크린샷 검토, PROGRESS 갱신, 커밋 "feat(FR-21): 홈 목록·달력과 빈 상태"
```

---

## STEP 9. 캘린더 한 번 추가 · 전체 점검 · v1.0 배포

```
docs/PRD.md의 FR-29와 14장(비기능), 16장(품질 기준)을 읽어 줘.

[1. 캘린더에 한 번 추가 (FR-29)]
- lib/calendar/ics.ts: 마감 항목 → .ics 문자열 (VEVENT, UID 고정, TZID Asia/Seoul, 마감 30분 전~마감 시각, 시간 없으면 종일, VALARM 하루 전·1시간 전, 제목 "[마감] {문장}", 설명에 같은 공지 체크리스트)
- 구글 캘린더 추가 링크 생성 (calendar.google.com/calendar/render?action=TEMPLATE&text=&dates=&ctz=Asia/Seoul&details=)
- 결과 화면·메모의 [📅 캘린더] 메뉴: [애플·삼성 캘린더 (.ics)] [구글 캘린더]
- 단위 테스트: .ics 형식(필수 필드, 줄바꿈 CRLF, 75자 접기), 종일/시간 일정, 링크 인코딩

[2. Must 전체 점검]
- docs/PROGRESS.md의 Must FR을 하나씩 "확인" 문장과 대조해 통과 여부 표로 보고해 줘. 미통과는 고쳐.
- 비기능: 아이콘 버튼 aria-label, 키보드만으로 던지기→결과→저장 가능한지, 대비, 모바일 360px 깨짐 여부
- E2E 전체 흐름(두 크기): 빈 상태 → 예시 체험 → 하이라이트 → 메모 → 저장 → 목록·달력 → 완료 체크 → 초기화

[3. 배포 준비]
- README 초안: 소개, 스크린샷 자리, 실행 방법, 환경 변수, 평가 결과(docs/EVAL.md 링크)
- Vercel 배포 체크리스트를 docs/DEPLOY.md로 (환경 변수 목록, 빌드 명령, 확인할 URL)

[완료 조건] typecheck → lint → test → test:e2e → build 모두 통과, 커밋 "feat(FR-29): 캘린더 추가와 v1.0 점검", 태그 v1.0.0
```

> 여기서 **직접 Vercel에 배포**하고, 배포 URL에서 휴대폰과 PC로 예시 체험을 한 번씩 해 보세요. 여기까지 되면 제출 가능한 v1.0입니다.

---

## STEP 10. 로그인 · 클라우드 저장 (Should)

> 준비: Supabase 프로젝트 생성, Authentication에서 Google·Email(매직 링크) 활성화, URL·키를 `.env.local`에 입력. 구글 OAuth 클라이언트는 Google Cloud Console에서 생성.

```
docs/PRD.md의 7.8(로그인), 11장(DB 테이블), FR-25·26·27·28을 읽어 줘.

[만들 것]
1. supabase/migrations/001_init.sql
   - profiles, notices, items(memo jsonb 포함), calendar_links 테이블 (PRD 11장 열 그대로)
   - 모든 테이블 RLS: 본인 행만 select/insert/update/delete
   - 회원 탈퇴 시 연쇄 삭제 (on delete cascade)
2. @supabase/ssr로 서버·브라우저 클라이언트, 미들웨어로 세션 갱신
3. 로그인 화면/모달 (7.8): 쭉이, "어디서든 이어서 보려면", [G 구글로 계속하기] [✉️ 이메일로 계속하기] [로그인 없이 둘러보기]
   - 매직 링크 만료 문구, 구글 로그인 취소 시 원래 화면 복귀
   - 구글 로그인 때는 캘린더 권한을 요청하지 않음
4. lib/store/supabase.ts — NoticeRepository의 Supabase 구현 (STEP 2와 같은 인터페이스)
   - 낙관적 업데이트(화면 먼저, 실패 시 되돌림 + "저장하지 못했어요. 다시 시도할게요" + 자동 재시도 3회)
   - 앱 포커스 시 다시 불러오기, 충돌은 updated_at 기준 마지막 수정 유지
5. getRepository(): 로그인 여부에 따라 local / supabase 선택
6. 게스트 데이터 옮기기 (FR-27): 로그인 직후 로컬에 공지가 있으면 "공지 N개를 내 계정으로 옮길까요?" [옮기기][나중에], 일부 실패 시 실패분만 로컬 유지
7. 헤더: 비로그인 [로그인] / 로그인 시 이니셜 아바타 + 메뉴(설정, 로그아웃)
8. 설정 화면에 [회원 탈퇴] (FR-28): 계정·공지·항목·캘린더 연결 즉시 삭제
9. 저장·캘린더 동기화·공유 버튼을 누를 때 비로그인이면 로그인 모달

[테스트]
- STEP 2의 저장소 테스트를 supabase 구현(모의 클라이언트)에도 똑같이 돌려 통과 (같은 테스트 스위트 공유)
- RLS: 다른 사용자 id로 조회 시 0건 (Supabase 로컬 또는 SQL 테스트)
- 통합: 게스트 3개 저장 → 로그인 → 옮기기 → 로컬 비워짐

[완료 조건] 4개 명령 + e2e 통과, PROGRESS 갱신, 커밋 "feat(FR-25): 로그인과 클라우드 저장"
```

---

## STEP 11. 구글 캘린더 동기화 · 구독 링크 (Should)

> 준비: Google Cloud Console에서 Calendar API 활성화, OAuth 동의 화면에 **테스트 사용자**(피어들 이메일) 추가. 심사 전에는 테스트 사용자 100명까지만 연결 가능합니다.

```
docs/PRD.md의 7.8(캘린더 연결), FR-30·31을 읽어 줘.

[구글 캘린더 동기화 (FR-30)]
1. 설정 → [구글 캘린더 연결] → OAuth (scope: https://www.googleapis.com/auth/calendar.app.created, access_type=offline, prompt=consent)
2. 리프레시 토큰은 TOKEN_ENCRYPTION_KEY로 AES-GCM 암호화해 calendar_links에 저장
3. 연결 시 전용 캘린더 "그래서 뭐 해?" 생성 후 기존 마감 전부 등록
4. 마감 저장→생성 / 수정→수정 / 삭제→삭제 / 완료→제목 앞 "✓" (items.gcal_event_id로 추적)
   일정: 마감 30분 전~마감 시각(시간 없으면 종일), 설명에 체크리스트와 앱 링크, 알림 30분 전(기본)·하루 전(선택)
5. 실패 시 "동기화 대기" 상태로 두고 /api/cron/calendar-retry (Vercel Cron 10분, CRON_SECRET 검사)에서 재시도
6. 권한 철회·토큰 만료 → 설정에 "다시 연결해 주세요", [연결 해제] 시 전용 캘린더 삭제 여부 확인
7. 결과 카드·메모에 "📅 구글 캘린더에 등록됨" 표시

[캘린더 구독 링크 (FR-31)]
1. calendar_links.ics_token: 추측 불가 32자, [링크 다시 만들기]로 재발급
2. app/cal/[token]/route.ts: text/calendar 응답, 미완료 마감 + 최근 30일 완료 마감, UID 고정, Asia/Seoul
3. 설정 화면: [애플 캘린더에 추가](webcal://) [구독 링크 복사] + "즉시 반영되지 않을 수 있어요" 안내

[테스트]
- 구글 API는 모의: 저장·수정·삭제·완료 각각 올바른 API 호출, 실패 시 대기열 적재, 재시도 성공
- 구독 피드: 형식 검사 통과, 다른 토큰으로 접근 시 404, 재발급 후 이전 토큰 404

[완료 조건] 4개 명령 통과, 실제 테스트 계정으로 저장→1분 안에 구글 캘린더 반영을 직접 확인, 커밋 "feat(FR-30): 구글 캘린더 동기화와 구독 피드"
```

---

## STEP 12. PDF · Word 입력 (Should)

```
docs/PRD.md의 FR-03, FR-06과 12장 "② 글자 읽기"를 읽어 줘.

[만들 것]
1. lib/files/pdf.ts (unpdf): 쪽별 텍스트 추출, 최대 10쪽, 하이퍼링크는 "글자 (주소)" 형태로 본문에 포함
   쪽당 글자 30자 미만이면 스캔본으로 판단 → 그 쪽을 이미지로 렌더링해 transcribe로 읽기
2. lib/files/docx.ts (mammoth): 본문 텍스트, 표는 "칸 | 칸", 하이퍼링크 "글자 (주소)"
3. /api/analyze에 file 필드 추가: .pdf·.docx 1개, 10MB·10쪽, 5,000자 초과 시 앞부분만 분석하고 결과에 truncated: true
4. 예외 문구: .doc·.hwp → "PDF나 .docx로 바꿔서 올려 주세요", 암호 PDF → "암호가 걸린 파일은 열 수 없어요", 10쪽 초과 안내
5. 던지기 화면의 PDF·Word 탭 활성화: 드롭 영역, 파일명·쪽수 표시, truncated면 결과 화면에 "앞부분만 정리했어요"
6. Notice.source에 'pdf' | 'docx' 저장, 던진 공지 카드에 출처 아이콘

[테스트] fixtures에 텍스트 PDF·스캔 PDF·표 있는 .docx·암호 PDF 각 1개 → 추출 결과 검사, 오류 코드 검사
[완료 조건] 4개 명령 통과, 커밋 "feat(FR-03): PDF·Word 입력"
```

---

## STEP 13. 쭉이에게 묻기 (Should)

```
docs/PRD.md의 7.7(챗봇 화면), API 명세(/api/chat), FR-36·37을 읽어 줘.
핵심 원칙: 챗봇 화면의 카드와 날짜는 AI 문장이 아니라 저장된 데이터로 그린다.

[서버: app/api/chat/route.ts]
1. 요청: question(1~200자), history(최근 10턴), items(게스트만: 항목 요약 — id, noticeId, noticeTitle, type, text, due, done, memo.facts)
   회원은 서버가 Supabase에서 직접 조회
2. Claude tool use, 도구 2개:
   - search_items({from?, to?, types?, keyword?, done?}) → 조건에 맞는 항목 목록
   - get_notice({id}) → 원문 rawText (회원: DB / 게스트: 요청에 포함된 원문 중 필요한 것만 클라이언트가 함께 보냄)
   도구 호출은 최대 3회
3. 시스템 프롬프트: 오늘 날짜·요일·시간대(Asia/Seoul) 제공, "이번 주=월~일", 던진 공지에 없으면 "던진 공지에서 찾지 못했어요", 공지와 무관한 질문은 정중히 거절, 짧은 해요체, 최종 답은 answer 도구로 {text, item_ids, citations[{notice_id, quote}]}
4. 검증 (FR-37): item_ids는 실제 존재하는 것만, citations의 quote는 findEvidence로 원문 확인 후 통과분만, 답변 문장 속 날짜(M/D, M월 D일)가 연결 카드의 날짜와 다르면 1회 재생성 → 그래도 다르면 text를 "아래 카드를 확인해 주세요"로 대체
5. 스트리밍 응답, 하루 30회 제한(429), 실패 시 1회 재시도, 대화는 저장하지 않음

[화면: app/ask/page.tsx]
1. 왼쪽(데스크톱)/위(모바일): 쭉이 + "내 일정, 쭉이에게 물어보세요" + 추천 질문 4개 (오늘 마감이 있으면 "오늘 끝내야 할 거 뭐야?"가 맨 위, 다음은 "이번 주 마감 알려줘", "놓치면 안 되는 거 있어?", 가장 최근 공지 기반 질문 1개)
2. 대화: 내 말풍선(ink), 쭉이 말풍선(흰 카드 + 라임 아바타 "쭉"), 답변 아래 ItemCard(저장 데이터로 렌더, 체크 가능, 클릭 시 메모), 출처 칩(클릭 시 결과 화면 하이라이트로 이동)
3. 입력창: "쭉이에게 물어보세요 · 예) 다음 주 화요일에 뭐 있어?", Enter 전송, Shift+Enter 줄바꿈
4. 하단 안내: "쭉이는 내가 던진 공지 안에서만 답해요. 중요한 내용은 출처를 눌러 확인하세요."
5. 공지 0개면 "아직 던진 공지가 없어요" + [＋ 던지기]

[평가: npm run eval:chat]
- eval/chat/questions.json: 평가 세트 공지 기반 질문 20개 + 정답 item 목록 (초안 작성 후 "검토 필요" 표시)
- 지표: 정답률(정답 항목을 정확히 가리킴), 근거 없는 답 건수(목표 0), 결과를 docs/EVAL.md에 기록

[테스트] 모의 AI로: 없는 item_id·원문에 없는 인용 → 화면에 안 나옴, 날짜 불일치 → 재생성/대체, 무관한 질문 → 거절 문구
[완료 조건] 4개 명령 + e2e 통과, eval:chat 1회 실행, 커밋 "feat(FR-36): 쭉이에게 묻기 챗봇"
```

---

## STEP 14. 공유 링크 (Should)

```
docs/PRD.md의 FR-32를 읽어 줘.

1. 결과 화면 [공유]: 로그인 필요, 처음 공유 시 "링크를 가진 누구나 볼 수 있어요" 확인 → notices.share_id 발급 → /s/{shareId} 링크 복사 + 토스트
2. app/s/[shareId]/page.tsx: 읽기 전용(체크·편집 불가) 결과 화면, [내 목록에 담기]로 내 저장소에 복사, 30일 만료, [공유 중지]로 즉시 무효
3. 공유 조회는 서버에서 share_id로만 (RLS 우회용 서버 함수, 필요한 열만 반환)
4. 만료·없는 링크: "사라졌거나 잘못된 링크예요"

[테스트] E2E: 시크릿 컨텍스트에서 공유 링크 열기 → 같은 원문·카드 읽기 전용, 공유 중지 후 접근 불가
[완료 조건] 4개 명령 + e2e 통과, 커밋 "feat(FR-32): 읽기 전용 공유 링크"
```

---

## STEP 15. 마무리 · README · 데모 준비

```
docs/PRD.md 17.2(3분 데모 시나리오)와 docs/EVAL.md를 읽어 줘.

1. docs/PROGRESS.md의 모든 FR 상태를 최종 확인하고, 미완료는 이유와 함께 표시
2. 전체 품질 명령 실행: typecheck → lint → test → test:e2e → build, 결과 보고
3. README.md 완성 (포트폴리오용)
   - 한 줄 소개 + 기획 의도(서사) 3~4줄
   - 배포 URL, 데모 GIF/스크린샷 자리(파일명 지정해 줘)
   - 핵심 기능 5개
   - "AI는 찾고, 코드는 확인한다": 근거 검증·날짜 검증·링크 검증·챗봇 검증을 짧게
   - 평가 결과 표 (docs/EVAL.md의 회차별 개선 이력 — 재현율 OO% → OO%)
   - 기술 스택, 아키텍처 그림(mermaid), 폴더 구조, 실행 방법, 환경 변수
   - 기술적 도전 과제 3개와 해결 (PRD "기술적 도전 과제" 기반)
4. 데모 준비: 데모용 계정에 예시 A·B와 공지 2~3개를 미리 넣는 스크립트(scripts/seed-demo.ts), 3분 시나리오대로 Playwright로 한 번 돌려 스크린샷 저장
5. 랜딩 메타: 파비콘·OG 이미지(쭉이), 페이지 제목, 설명

[완료 조건] 모든 명령 통과, 커밋 "docs: README와 데모 준비", 태그 v1.1.0
```

---

## 부록 A. 자주 쓰는 프롬프트

**버그 수정**
```
다음 버그를 고쳐 줘.
- 현상: (무엇이 어떻게 잘못되는지)
- 재현 방법: (어느 화면에서 무엇을 하면)
- 기대 동작: (PRD의 FR-xx 기준으로 어떻게 돼야 하는지)
먼저 원인을 찾아 설명하고, 이 버그를 잡는 실패하는 테스트를 먼저 쓴 다음 고쳐. 다른 기능을 건드리지 마.
끝나면 4개 명령을 모두 돌려 통과를 확인해.
```

**화면 디자인 점검**
```
/{경로} 화면을 Playwright로 1280px과 390px에서 스크린샷 찍어서 docs/DESIGN.md와 비교해 줘.
어긋난 점(색 토큰, 간격, 글꼴 크기, 라임 사용 면적, 도장·형광펜·메모지 표현, 모바일 깨짐)을 목록으로 보여 주고, 내가 승인하면 고쳐.
```

**코드 리뷰 (커밋 전)**
```
마지막 커밋 이후 변경 사항을 리뷰해 줘. 기준:
1) CLAUDE.md 규칙 위반(순수 함수 분리, 비밀 값 노출, Asia/Seoul, any 사용, 임의 색상)
2) AI 응답을 검증 없이 쓰는 곳
3) 누락된 테스트, 처리 안 된 예외 상황(PRD의 "예외" 항목 기준)
4) 접근성(aria-label, 키보드)
심각한 것부터 정리하고, 고칠 것은 내가 고르면 고쳐.
```

**진행 상황 정리 (작업 재개할 때)**
```
CLAUDE.md, docs/PROGRESS.md, 최근 커밋 10개를 읽고 지금 어디까지 왔는지, 다음에 할 일 3가지를 우선순위대로 알려 줘.
```

**범위를 줄여야 할 때**
```
남은 시간이 N시간이야. docs/PROGRESS.md 기준으로 남은 FR 중에서 데모와 피어 평가에 가장 중요한 것만 골라 계획을 다시 짜 줘.
빼는 기능은 PROGRESS.md에 "다음 버전"으로 옮기고, README의 로드맵에 반영해.
```

## 부록 B. 진행 팁
- **수치 기록을 잊지 마세요.** STEP 4의 평가 결과와 개선 이력이 면접에서 가장 강력한 이야기입니다("재현율 OO% → OO%").
- **AI 호출 비용:** 테스트는 모두 모의 응답을 쓰고, 실제 호출은 eval과 직접 확인할 때만 합니다.
- **커밋을 자주:** 단계마다 커밋해 두면 망가졌을 때 `git reset`으로 바로 돌아갈 수 있습니다.
- **시간 배분 예시:** 오늘 오후 STEP 0~4, 내일 오전 STEP 5~8, 내일 오후 STEP 9(배포) → 남는 시간에 STEP 13(챗봇) → 10~12 → 15.
