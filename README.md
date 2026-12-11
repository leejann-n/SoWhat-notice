<div align="center">

# SoWhat? 그래서 뭐 해?

**Paste a long notice, get the deadlines, to-dos, risks and prohibitions — each backed by the exact sentence in the original text.**

긴 공지를 붙여 넣으면, 쭉이가 **마감 · 할 일 · 놓치면 · 금지**만 **원문 근거와 함께** 뽑아 줘요.

[**배포 사이트 열기 → sowhat-notice.vercel.app**](https://sowhat-notice.vercel.app)

![새 공지 → 결과 카드 → 체크 데모](docs/images/demo.gif)

<sub>새 공지 추가 → 결과 카드(원문 근거 형광펜) → 완료 체크. 예시 공지와 모의 AI 응답으로 만든 화면이에요.</sub>

</div>

---

## 왜 만들었나

학교·학원·동아리·회사 공지는 길고, 정말 해야 할 일은 한두 문장에 묻혀 있어요. 마감을 놓치는 건 대부분 "읽었지만 못 봐서"예요.

- **대상**: 단체 채팅방과 이메일로 긴 공지를 자주 받는 학생·직장인
- **문제**: 요약 AI는 그럴듯하지만 **틀린 날짜를 자신 있게 말해요.** 마감 공지에서는 이게 가장 위험해요.
- **접근**: AI가 찾고, **코드가 원문과 대조해 확인**해요. 확인이 안 되는 항목은 버리지 않고 "확인 필요"로 표시해서 사람이 판단하게 해요.

## 핵심 기능

| | |
|---|---|
| ![소개](docs/images/welcome-desktop.jpg) | **소개 화면** — 처음 온 사람에게 3–4초 시연(긴 공지 → 4종류 카드)을 CSS/SVG만으로 보여 줘요. 로그인했거나 이미 본 사람은 곧장 홈으로 가요. ([D52](docs/PRD.md)) |
| ![새 공지](docs/images/new-notice-desktop.jpg) | **새 공지 추가** — 텍스트, 캡처 이미지(최대 3장), PDF·Word를 넣어요. 5,000자를 넘으면 조용히 자르지 않고 몇 자가 빠지는지 알려 줘요. 안드로이드에서는 카톡 등의 **공유**로 글을 바로 보낼 수 있고(앱 설치 필요), 아이폰은 단축어를 쓰면 돼요. ([SHARE.md](docs/SHARE.md)) |
| ![결과](docs/images/result-desktop.jpg) | **결과 + 근거 형광펜** — 항목마다 원문 근거 문장이 유형별 색으로 칠해져요. 카드를 누르면 원문이 따라 움직이고, 반대로 형광펜을 누르면 카드가 나와요. 검증을 못 한 항목은 "확인 필요"예요. |
| ![홈 달력](docs/images/home-calendar-desktop.jpg) | **홈 · 달력** — 통합 할 일 목록(D-day 도장), 월간 달력, 완료율. 게스트는 브라우저(localStorage)에, 로그인하면 Supabase에 저장돼요. |
| ![쭉이에게 묻기](docs/images/ask-desktop.jpg) | **쭉이에게 묻기** — "특강 신청 언제까지야?"처럼 물으면 **내가 저장한 공지 안에서만** 답해요. 답 옆 카드는 AI 문장이 아니라 저장된 데이터로 그려요. |
| ![설정 캘린더](docs/images/settings-calendar-desktop.jpg) | **구글 캘린더 자동 동기화** — 전용 캘린더에 마감이 들어가고, 완료하면 제목에 ✓가 붙어요. 애플·삼성용 `.ics` 구독 링크도 있어요. |
| ![공유](docs/images/share-desktop.jpg) | **공유 링크** — 로그인 없이 읽기 전용으로 열려요(30일 뒤 만료, 검색 제외). 받은 사람은 [내 목록에 담기]로 복사할 수 있어요. |

모바일(375px)도 같은 기능이에요.

| 소개 | 홈 | 결과(원문 탭) |
|---|---|---|
| ![소개 모바일](docs/images/welcome-mobile.jpg) | ![홈 모바일](docs/images/home-mobile.jpg) | ![결과 모바일](docs/images/result-mobile.jpg) |

> 스크린샷은 `npm run screenshots`로 만들어요. 로컬 빌드 + 가짜 Supabase + 예시 공지만 쓰므로 실제 계정 정보가 들어가지 않아요. 설정 화면의 이메일은 가짜 값이에요. ([`scripts/screenshots/capture.ts`](scripts/screenshots/capture.ts))

## 설계 원칙: "AI는 찾고, 코드는 확인한다"

AI 응답은 **절대 그대로 화면에 쓰지 않아요.** 모든 응답은 코드 검증 단계를 통과해야 해요.

```mermaid
flowchart LR
  A[공지 원문] --> B[AI가 항목 추출]
  B --> C{Zod 스키마 검사}
  C -- 실패 --> X[분석 오류 / 재요청 / 대체 모델]
  C -- 통과 --> D{근거 검증 FR-10<br/>근거 문장이 원문에 실제로 있나}
  D -- 없음 --> R[needsReview: 확인 필요]
  D -- 있음 --> E{날짜 검증 FR-09<br/>상대 날짜는 코드가 계산, 시각은 Asia/Seoul}
  E -- 불일치 --> R
  E -- 일치 --> F[링크·사실 확인 FR-35<br/>원문에 있는 http·https 주소만 표시]
  R --> F
  F --> G[(저장)]
  G --> H[쭉이에게 묻기]
  H --> I{인용 검증 FR-37<br/>항목 id 실존 · 인용문이 원문에 있나 · 날짜 일치}
  I -- 실패 --> J[1회 재생성 / 답 거절]
  I -- 통과 --> K[카드는 저장된 데이터로 렌더]
```

- **근거 검증**: AI가 가져온 근거 문장이 원문에 없으면 그 항목은 `needsReview`로 표시해요(버리지 않아요).
- **날짜 계산**: "내일", "다음 주 금요일" 같은 말은 AI가 아니라 `lib/core/dates.ts`가 공지 날짜 기준으로 계산해요.
- **링크·사실**: 원문에 실제로 있는 `http(s)` 주소만 보여 줘요.
- **챗봇**: 항목 id가 실제로 있는지, 인용문이 원문에 있는지, 답의 날짜가 저장 데이터와 같은지 확인하고, 틀리면 한 번 다시 만들게 해요.

규칙의 원문은 [`CLAUDE.md`](CLAUDE.md) 2장, 요구사항은 [`docs/PRD.md`](docs/PRD.md)에 있어요.

## 품질 수치

모두 저장소에 기록된 측정값이에요. 측정하지 않은 것은 적지 않았어요.

| 지표 | 값 | 측정일 | 출처 |
|---|---|---|---|
| 추출 재현율 (목표 85%) | **96.7%** (117/121) · 이전 공식 96.7% (12/09 6회차) | 2026-12-11 | [EVAL.md 최종](docs/EVAL.md) |
| 추출 정밀도 (목표 80%) | **84.8%** (117/138) · 이전 85.4% | 2026-12-11 | [EVAL.md 최종](docs/EVAL.md) |
| 날짜 정확도 (목표 90%) | **96.2%** (51/53) · 이전 96.3% | 2026-12-11 | [EVAL.md 최종](docs/EVAL.md) |
| 놓친 마감 정답 | **0개** · 이전 0개 | 2026-12-11 | [EVAL.md 최종](docs/EVAL.md) |
| 챗봇 정답률 (목표 90%) | **100%** (20/20) · 이전 공식 95% (19/20, 12/10 D40) | 2026-12-11 | [EVAL.md D55 이후](docs/EVAL.md) |
| 챗봇 근거 없는 답 (목표 0건) | **0건** · 코드 보강(D55) 전 12/11 최종 1건, 12/10 D40 공식 0건 | 2026-12-11 | [EVAL.md D55 이후](docs/EVAL.md) |
| 단위·통합 테스트 | **1,365개** (123개 파일) 통과 | 2026-12-11 | [PROGRESS.md](docs/PROGRESS.md) |
| E2E (Playwright) | **164개** 통과, 1개 건너뜀, flaky 0 | 2026-12-11 | [PROGRESS.md](docs/PROGRESS.md) |
| 접근성 axe | 9개 화면 × 375·1280px **위반 0건** (조치 후) | 2026-12-10 | [QUALITY.md 7-1](docs/QUALITY.md) |
| Lighthouse (배포, 모바일) | 결과 화면 성능 100 · 접근성 98(이후 제목 단계 수정) | 2026-12-10 | [QUALITY.md 2장](docs/QUALITY.md) |
| Lighthouse (**빈 상태 홈(처음 온 사람·공지가 없는 사람)**, 로컬 빌드, 실제 throttling 3회) | LCP 중앙값 **4.12초 → 3.54초(글꼴 2MB → 핵심 109KB 서브셋) → 1.56초(첫 화면 뼈대를 서버 HTML로, D58)**. 이 화면은 목표 2초 **통과**, 성능 96–99, CLS 0.031. **공지가 있는 사람의 홈은 개선되지 않았어요**(한계 참고) | 2026-12-11 | [QUALITY.md 2-1·2-2장](docs/QUALITY.md) |
| Lighthouse (첫 방문 소개 화면, 로컬 빌드) | 성능 91–95 · LCP 2.2–2.4초 (실제 throttling) | 2026-12-11 | [PROGRESS.md](docs/PROGRESS.md) |
| 이미지 글자 읽기(FR-06 OCR, 목표 95%) | **98.9%** (편집 거리 16 / 정답 1,478자), 핵심 정보 32/32 일치. **깨끗한 화면 캡처 5장**만 측정, 사진 촬영 이미지는 없음 | 2026-12-11 | [EVAL.md 글자 읽기 평가](docs/EVAL.md) |

**읽을 때 주의**
- 추출 평가는 **개발자가 쓴 가상 공지 20건**이라 실제 공지보다 깔끔해요. 모델마다 한 번씩 잰 값이에요.
- 챗봇 수치는 정답이 **초안(사람이 아직 검토하지 않음)**이고, 채점 규칙을 결과를 본 뒤 한 번 고쳤어요(과정은 EVAL.md에 그대로 적었어요). 12/11 최종 평가는 고정된 규칙 그대로 다시 쟀고, 이전 공식 수치와 나란히 적었어요. 한 번씩 잰 값이에요.
- 홈 첫 화면 LCP는 시뮬레이션 방식에서 12–13초로 나오지만 실제 throttling(3.5초)과 크게 달라 신뢰하지 않아요(QUALITY.md 2장). 실제 throttling의 원인은 확정했고, 빈 상태 홈은 고쳤어요(제목이 JS 뒤에 그려지고, 2MB 글꼴이 JS와 회선을 다퉜어요. 3.5초 → 1.6초). 배포 사이트·시뮬레이션 방식은 다시 재지 않았어요(QUALITY.md 2-2장).

## 문제 해결 사례

증상 → 원인 → 해결 → 재발 방지 순서예요. 자세한 기록은 [PROGRESS.md](docs/PROGRESS.md)에 있어요.

**1. 공유 링크를 만들면 새로고침 뒤 사라지고 404가 났어요 (FR-32)**
- 증상: [공유 링크 만들기]는 성공했는데 새로고침하면 공유가 풀리고 링크가 404.
- 원인(재현 테스트로 확인): 0.5초 자동 저장이 **저장소 캐시의 낡은 공지를 통째로 upsert**해서 `share_id`를 null로 덮어썼어요.
- 해결: 저장 함수는 공유 열을 절대 쓰지 않고, 공유 열은 공유 API만 바꿔요. 공유 생성은 저장 뒤 DB를 다시 읽어 확인하고 없으면 오류로 돌려줘요.
- 재발 방지: 수정 전에 실패하던 `supabaseDb.share.test.ts`와 `share.test.ts`의 "저장했다는데 없으면 던진다" 테스트.

**2. 크론이 돌지 않았어요: `CRON_SECRET` 누락 (FR-30)**
- 증상: 캘린더 자동 동기화 크론이 실제로 실행됐는지 알 수 없었어요. Hobby 요금제는 로그를 1시간만 보관해요.
- 원인: Vercel에 `CRON_SECRET`이 없어서 인증에 실패했어요.
- 해결: 환경 변수를 추가하고 재배포. 수동 실행 두 번이 모두 성공으로 기록됐어요.
- 재발 방지: 크론이 실행마다 Supabase `cron_runs`에 결과(`ok`, `unauthorized`, `no_secret_configured` 등)를 남겨요. 로그가 사라져도 원인을 볼 수 있어요. ([DEPLOY.md](docs/DEPLOY.md))

**3. 구글 캘린더에 19:00 마감이 9시간 어긋나 들어갔어요 (FR-30)**
- 증상: 마감 19:00이 구글에 오전 9:30으로 들어갔다가, 완료 체크 뒤 맞는 시각으로 바뀌었어요.
- 원인: **코드만으로는 확정하지 못했어요.** `TZ=UTC`, `America/Los_Angeles`, `Asia/Seoul`에서 모두 18:30–19:00이 나와 서버 시간대 문제는 아니었어요. 이후 서버 설정을 고치고 재배포한 뒤 시각이 모두 맞는 것을 사용자가 확인했어요.
- 해결(방어): 시각에 `+09:00` 오프셋을 붙여 구글이 `timeZone`을 어떻게 읽어도 같은 순간이 되게 했고, 동기화 중 낡은 값이 완료 표시를 덮지 않도록 변경을 다시 읽어 맞추게 했어요.
- 재발 방지: 세 시간대에서 "서울 19:00 → 18:30–19:00 +09:00" 만들기·고치기·복구 경로 테스트.

**4. 프롬프트 규칙을 더했더니 재현율이 74.4%로 떨어졌어요 (D28→D30)**
- 증상: 정밀도를 올리려고 추출 규칙 3개를 넣은 3회차에서 재현율 92.6% → **74.4%**, 놓친 `risk`가 3개 → 21개.
- 원인: "불이익은 별도 항목으로 만들지 않는다" 규칙 ③이 서비스 핵심 유형인 `risk`를 숨겼어요.
- 해결: 규칙 ③을 철회하고 행사·일정은 마감이 명시된 것만 뽑게 다듬었어요(D30). 5회차 재현율 **98.3%**.
- 재발 방지: 기준을 **돌리기 전에** 문서에 적고(채택/되돌림 조건), 결과를 본 뒤 바꾸지 않았어요. 회차별 기록과 실패한 회차까지 [EVAL.md](docs/EVAL.md)에 남겨요.

**5. 5,000자를 넘으면 뒷부분이 조용히 잘렸어요 (QUALITY W1)**
- 증상: 5,200자를 붙여 넣으면 카운터만 5,000으로 바뀌고 200자가 사라졌어요. 안내는 낭독도 되지 않았어요.
- 원인: 입력칸에서 자르기만 하고 사용자에게 알리지 않았어요.
- 해결: 넘으면 "5,000자까지만 읽어요. 나머지 200자는 빠져요"를 `role="status"`로 바로 보여 주고, [쭉 정리하기]를 누르면 같은 문구의 확인 창을 띄워요.
- 재발 방지: 품질 점검 때 찾은 항목마다 테스트를 먼저 쓰고 고쳤어요([QUALITY.md 7장](docs/QUALITY.md)).

**6. 챗봇의 근거 없는 단정 (D55)** — 찾음: 최종 평가에서 "다음 달 시험은 없어요"처럼 카드·출처 없이 단정한 답 1건 → 코드로 막음: 카드·인용이 0개인 답은 모델 문장 대신 정해진 거절 문구 + 안내 한 줄로 바꿈(프롬프트가 아니라 코드) → 재측정: 같은 규칙에서 근거 없는 답 0건, 정답률 20/20 ([EVAL.md D55 이후](docs/EVAL.md)).

## 개발 방식

- **하네스**: [`CLAUDE.md`](CLAUDE.md)에 규칙을 고정하고 AI 코딩 도구(Claude Code)가 항상 따르게 했어요. 예: `lib/core`는 순수 함수만, 날짜는 항상 `Asia/Seoul`, 외부 API는 테스트에서 모의, 색상은 디자인 토큰만.
- **테스트 먼저**: `lib/core`는 단위 테스트를 먼저 써요(TDD). 외부 API(Claude·Supabase·Google)는 테스트에서 모의하고 실제 호출은 `eval`에서만 해요.
- **완료 조건**: `typecheck → lint → test → test:e2e → build`가 모두 통과해야 해요.
- **결정 기록**: 되돌릴 수 있도록 이유를 남겨요. [PRD.md의 결정 표 D1–D54](docs/PRD.md) · 진행 상황은 [PROGRESS.md](docs/PROGRESS.md) · 디자인 규칙은 [DESIGN.md](docs/DESIGN.md).
- **프롬프트 기록**: [PROMPTS.md](PROMPTS.md)는 단계별 작업 지시의 기록이에요.

## 기술 스택

Next.js 16 (App Router) · TypeScript strict · Tailwind CSS v4 · Zod · date-fns(Asia/Seoul 고정) · `@anthropic-ai/sdk`(Sonnet 기본, Haiku 대체) · Supabase(Auth + Postgres + RLS) · Google Calendar API · iCalendar(.ics) · pdfjs-dist(PDF)·mammoth(Word) · Vitest + Testing Library · Playwright · Vercel(서울 리전)

## 폴더 구조

```
app/          화면과 API 라우트 (analyze, chat, calendar, share, cron)
components/   UI 컴포넌트 (ui, notice, home, chat, welcome, settings)
lib/core/     순수 함수만 (날짜·근거 검증·달력 계산 등)
lib/ai/       프롬프트·스키마·AI 클라이언트
lib/store/    저장소 인터페이스 (게스트 localStorage / 회원 Supabase)
lib/calendar/ 구글 캘린더, .ics
supabase/     마이그레이션(DB 스키마·RLS)
eval/         추출·챗봇 평가 세트와 채점
e2e/          Playwright (가짜 Supabase 포함)
scripts/      스크린샷 자동 생성
docs/         PRD · DESIGN · EVAL · QUALITY · DEPLOY · PROGRESS
```

## 로컬 실행

Node.js 24 이상이 필요해요.

```bash
npm install
cp .env.example .env.local   # 키 이름만 들어 있어요. 값은 직접 채워요 (절대 커밋하지 마세요)
npm run dev                  # http://localhost:3000
```

| 명령 | 설명 |
|---|---|
| `npm run typecheck` · `npm run lint` | 타입 검사 · 린트 |
| `npm test` | 단위·통합 테스트 (Vitest) |
| `npm run test:e2e` | E2E (빌드한 앱 + 가짜 Supabase) |
| `npm run build` | 빌드 |
| `npm run eval` · `npm run eval:chat` · `npm run eval:ocr` | 정확도 평가 (**실제 AI 호출, 비용 발생**) |
| `npm run screenshots` | README 스크린샷·데모 GIF 다시 만들기 (ffmpeg 필요, AI 호출 없음) |

환경 변수의 이름과 설명은 [`.env.example`](.env.example)이, 배포 절차(Supabase·구글 OAuth·Vercel)는 [DEPLOY.md](docs/DEPLOY.md)가 설명해요. 로그인·캘린더 없이 게스트 모드로 쓰려면 `ANTHROPIC_API_KEY`만 있으면 돼요.

## 한계와 다음 계획

- **공유로 보내기**는 글만 받아요. 아이폰은 단축어를 직접 만들어야 하고(실기기 미확인), 링크만 주는 앱은 캡처해서 올리거나 붙여 넣어야 해요. 이미지 공유는 서비스 워커가 필요해서 아직 없어요. ([SHARE.md](docs/SHARE.md))
- **구글 "확인하지 않은 앱"**: 구글 캘린더 권한 심사를 받지 않아 테스트 사용자 100명까지만 쓸 수 있고, 연결할 때 경고 화면이 나와요. 애플·삼성용 구독 링크는 그대로 써요. ([PRD.md](docs/PRD.md) 위험 표)
- **Vercel Hobby 제약**: 크론은 하루 1번만 허용되고 로그는 1시간만 보관돼요. 그래서 크론 기록을 DB에 남겨요. ([DEPLOY.md](docs/DEPLOY.md))
- **로그인 풀림: 재현 안 됨, 진단 기록으로 관찰 중**: 배포 직후 로그인이 풀리는 현상이 예전에 있었지만 원인을 확정하지 못했어요. 토큰 만료 + 배포 뒤에도 로그인이 유지되는 것을 확인했고, 진단 기록을 넣은 뒤 사용자가 누르지 않은 로그아웃은 없었어요. 원인을 찾아 고친 것은 아니라서 계속 지켜보고 있어요. ([PROGRESS.md](docs/PROGRESS.md), [QUALITY.md](docs/QUALITY.md))
- **Safari 실기기 미확인**: Playwright WebKit(Windows 빌드)로 핵심 흐름만 확인했어요. iOS Safari·Samsung Internet 실기기는 아직이에요. ([QUALITY.md 7-3](docs/QUALITY.md))
- **이미지 글자 읽기(OCR)** 98.9%는 화면 캡처 5장에서 잰 값이에요. 사진으로 찍은 종이·기울어진 이미지는 아직 측정하지 못했어요(실제로는 더 낮을 수 있어요). 홈 LCP는 부분 해결이에요. 빈 상태 홈(처음 온 사람·공지가 없는 사람)은 1.56초로 PRD 목표 2초를 맞췄지만, **공지가 있는 사람은 개선되지 않았어요**: 진짜 인사와 할 일 카드는 여전히 JS 뒤에 보이고, LCP 지표는 임시 문구로 잡혀 실제보다 좋게 나오기 때문에 이 사람의 속도 개선으로 세지 않아요.
- **챗봇 평가는 한 번씩 잰 값**이고 정답 파일은 사람이 검토하기 전 초안이에요. "근거 없는 답 0건"은 카드·인용이 없는 답을 코드가 거절 문구로 바꾼 뒤의 값이에요(D55). 모델이 근거 없이 단정하려는 경향 자체가 사라진 것은 아니에요.
