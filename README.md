# 그래서 뭐 해? (SoWhat?)

긴 공지(텍스트·캡처)를 던지면 AI가 **마감 · 할 일 · 놓치면 · 금지**를 **원문 근거와 함께** 뽑아 주고, 목록·달력·캘린더 추가로 관리하는 웹 서비스예요.
"AI는 찾고, 코드는 확인한다": AI 응답은 스키마·근거·날짜 검증을 거친 뒤에만 화면에 나와요.

> 스크린샷 자리 (배포 후 채워요)
>
> | 홈 (목록) | 홈 (달력) | 결과 (원문·카드) | 메모 |
> |---|---|---|---|
> | `docs/img/home.png` | `docs/img/calendar.png` | `docs/img/result.png` | `docs/img/memo.png` |

## v1.0에서 되는 것

- 텍스트·이미지(최대 3장) 공지 → 항목 추출, 근거 하이라이트, 확인 필요 표시
- 항목 편집·삭제·추가, 할 일 메모(링크·핵심 정보·내 메모)
- 통합 할 일 목록(D-day 도장), 월간 달력, 완료 체크, 공지 삭제·전체 초기화
- 마감 하나씩 캘린더에 추가: 애플·삼성(.ics), 구글 캘린더 링크
- 게스트 저장(브라우저 localStorage)

로그인·클라우드 저장·캘린더 자동 동기화·챗봇·PDF/Word 입력은 다음 버전이에요 (`docs/PROGRESS.md`).

## 실행 방법

Node.js 24 이상이 필요해요.

```bash
npm install
cp .env.example .env.local   # 값을 채워요
npm run dev                  # http://localhost:3000
```

| 명령 | 설명 |
|---|---|
| `npm run typecheck` | 타입 검사 |
| `npm run lint` | 린트 |
| `npm test` | 단위·통합 테스트 (Vitest) |
| `npm run test:e2e` | E2E (Playwright, 빌드한 앱으로 실행) |
| `npm run build` | 빌드 |
| `npm run eval` | 추출 정확도 평가 (**실제 AI 호출, 비용 발생**) |

작업 완료 조건: `typecheck → lint → test → test:e2e → build` 모두 통과.

## 환경 변수

| 이름 | v1.0 | 설명 |
|---|---|---|
| `ANTHROPIC_API_KEY` | 필요 | 서버에서만 사용 |
| `ANTHROPIC_MODEL` | 필요 | 기본 `claude-sonnet-5-5` |
| `ANTHROPIC_FALLBACK_MODEL` | 필요 | 기본 `claude-haiku-5-5` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | 나중 | 로그인·클라우드 저장 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET` | 나중 | 구글 캘린더 동기화 |

비밀 값에는 `NEXT_PUBLIC_`을 붙이지 않아요.

## 정확도 평가

가상 공지 20건으로 재현율·정밀도·날짜·유형 정확도를 채점해요. 결과와 회차별 기록은 [docs/EVAL.md](docs/EVAL.md)에 있어요.

## 비용과 사용량

- 분석 1회당 AI 응답은 최대 4,000토큰으로 제한해요(D22). 이미지는 보내기 전에 줄여요.
- 응답 시간(평균·최대)은 [docs/EVAL.md](docs/EVAL.md)에 기록해요. 1회당 비용은 아직 실측하지 않았어요.
- 호출 제한은 IP당 분당 5회(메모리 기반)이고, Anthropic 콘솔에 월 지출 한도를 걸어 둬요. 자세한 내용은 [docs/DEPLOY.md](docs/DEPLOY.md).

## 문서

[PRD](docs/PRD.md) · [디자인](docs/DESIGN.md) · [진행 상황](docs/PROGRESS.md) · [배포](docs/DEPLOY.md) · [평가](docs/EVAL.md)
