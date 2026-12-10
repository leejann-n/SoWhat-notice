# 진행 상황

상태: 대기 / 진행 / 완료. 작업이 끝날 때마다 갱신한다.

| FR | 이름 | 우선순위 | 상태 | 메모 |
|---|---|---|---|---|
| FR-01 | 텍스트 입력 | Must | 완료 | `/new` 화면·통합·E2E (결과 화면 연결은 STEP 7) |
| FR-02 | 이미지 입력 | Must | 완료 | 끌어다 놓기·선택·붙여넣기, 1~3장 미리보기 |
| FR-03 | PDF · Word 파일 입력 | Should | 완료 | 브라우저에서 읽기(pdf.js·mammoth, D48). 글자 PDF 10쪽·스캔 PDF 5쪽, 표는 "칸 \| 칸", E2E로 실제 worker 확인. 암호 PDF는 단위 테스트만 |
| FR-04 | 공지 날짜 지정 | Must | 완료 | 날짜 칩, 비우면 오늘 |
| FR-05 | 입력 검증과 호출 제한 | Must | 완료 | /api/analyze 서버 검증·IP 제한(메모리, 분당 5회). 429에 남은 초. Vercel에서는 인스턴스마다 따로 센다(`docs/DEPLOY.md`) |
| FR-06 | 이미지 · 스캔 문서 글자 읽기 | Must | 진행 | **v1.0 점검 미통과**: 확인 문장(이미지 5건 글자 일치율 95%)을 측정하지 못했다. 정답 글자와 채점 스크립트가 없다. 실제 이미지 호출은 16.png 1회(5개 항목)만 확인 |
| FR-07 | 구조화 추출 | Must | 완료 | API·프롬프트·화면 연결. 예시 A 실제 호출 7개 = 기대 결과 (D21) |
| FR-08 | 항목 유형 분류 | Must | 완료 | lib/core 단위 테스트, 평가 유형 정확도 98.3%(5회차) |
| FR-09 | 날짜 해석과 검증 | Must | 완료 | lib/core 단위 테스트(확인 문장 예시 전부), 결과 화면 연결 |
| FR-10 | 근거 검증 | Must | 완료 | lib/core 단위 테스트, 결과 화면 하이라이트 연결 |
| FR-11 | 확인 필요 표시 | Must | 완료 | lib/core 단위 테스트, 결과 화면 "확인 필요" 연결(E2E) |
| FR-12 | 실패 처리와 재시도 | Must | 완료 | 서버 재시도(재요청→대체 모델, D27)·45초 제한, 화면 [다시 시도]·입력 보존(통합·E2E) |
| FR-13 | 진행 상태 표시 | Must | 완료 | 3단계 표시·스켈레톤·취소·20초 안내 |
| FR-14 | 원문·카드 2단 화면 | Must | 완료 | 1280px 2단(원문 52%)·390px 탭, 유형 그룹·개수, E2E 두 크기 |
| FR-15 | 근거 하이라이트 연동 | Must | 완료 | `lib/core/highlight`, 카드↔원문 양방향 스크롤·1.5초 강조, 겹침 처리, E2E (D36) |
| FR-16 | 항목 편집·삭제·추가 | Must | 완료 | `lib/core/items`, 인라인 편집·삭제 5초 되돌리기·직접 추가, 통합 테스트 |
| FR-17 | 공지 저장 | Must | 완료 | 저장 전 편집·메모 함께 저장, 저장 후 0.5초 자동 저장, 나가기 확인, 홈 토스트. 캘린더 자동 등록은 FR-30 |
| FR-18 | 통합 할 일 목록 정렬 | Must | 완료 | `lib/core/{sort,home}`, 홈 목록(지난 마감 맨 위 "지남" 도장, 출처 공지 제목), 유형·완료 숨기기 필터를 `sowhat:v1:prefs`에 기억 |
| FR-19 | D-day 도장 | Must | 완료 | 홈·달력 날짜 목록·메모에 도장 연결 |
| FR-20 | 완료 체크 | Must | 완료 | 홈 체크 → 도장 효과(0.7초) 뒤 아래로 이동, 결과 화면·새로고침 뒤에도 유지(통합 테스트), 공지 카드 완료 n/m 갱신 |
| FR-21 | 달력 보기 | Must | 완료 | 월간(월요일 시작·서울), 칸당 막대 2개 +N, 완료는 회색 취소선, 날짜 선택 목록, 모바일 주간 줄·펼치기·스와이프, E2E 12/9·12/10 |
| FR-22 | 공지 목록과 삭제 | Must | 완료 | 던진 공지 카드, 메뉴 [삭제] → 확인 → 5초 되돌리기, 통합 목록에서 제거·복구 |
| FR-23 | 빈 상태와 예시 체험 | Must | 완료 | 빈 상태, `/new?example=b`, 분석 실패 시 `lib/exampleResult` 결과 + "예시 결과예요", E2E 첫 화면→저장→홈 카드 |
| FR-24 | 게스트 저장 (브라우저) | Must | 완료 | 왕복·깨진 JSON 복구 단위 테스트, 화면 연결 |
| FR-25 | 회원가입 · 로그인 | Should | 완료(구글 실연결 확인, 이메일 미확인) | 로그인 모달(구글 주 버튼·이메일 매직 링크, D42), 만료·취소 처리, 헤더 아바타 메뉴, `requireLogin` 게이트·게스트 첫 저장 안내(D44). E2E는 요청을 모의. **구글 로그인은 로컬·배포에서 확인함. 이메일 매직 링크는 발송 한도로 미확인** |
| FR-26 | 클라우드 저장 · 기기 간 동기화 | Should | 완료 | `lib/store/supabase.ts`(낙관적·재시도 3회·포커스·updated_at), local과 공통 테스트, 실제 DB로 RLS·왕복·연쇄 삭제 확인(2026-12-10). D45·D46 |
| FR-27 | 게스트 데이터 옮기기 | Should | 완료 | 로그인 직후 [옮기기][나중에], 일부 실패 시 실패분만 로컬 유지, 설정에서 다시 옮기기. 통합 테스트(3개 → 로컬 비워짐) |
| FR-28 | 데이터 초기화 · 회원 탈퇴 | Must | 완료 | 게스트: 홈 맨 아래 [모든 데이터 지우기] → "지우기" 입력 확인 → clearAll(E2E). 회원: 설정 → [회원 탈퇴] → "탈퇴" 입력 → `/api/account/delete`(서비스 키, cascade). 전용 캘린더 일정 삭제는 FR-30에서 |
| FR-29 | 캘린더에 한 번 추가 | Must | 완료 | `lib/calendar/{event,ics,googleLink}` 단위 테스트, 결과 화면 헤더·메모 [📅 캘린더] 메뉴(.ics 다운로드·구글 링크), E2E |
| FR-30 | 구글 캘린더 자동 동기화 | Should | 완료(배포에서 연결·일정 생성 확인, 수정·완료 반영은 미확인) | 직접 OAuth(`/api/calendar/{connect,callback}`), 토큰 암호화, 차이만 반영하는 동기화(`lib/server/gcal/sync.ts`), 저장 뒤·설정 화면 열 때·하루 1번 크론, 알림 선택, 연결 해제, 탈퇴 시 정리. D50. 구글에 실제로 눌러 보는 확인은 사용자 몫 |
| FR-31 | 캘린더 구독 링크 (아이폰 · 삼성) | Should | 완료 | `lib/calendar/{token,feed}`, `app/cal/[token]/route.ts`(서비스 키, 토큰 주인만), 설정 → 캘린더 구독([애플 캘린더에 추가]·복사·다시 만들기, 비로그인은 requireLogin). D49 |
| FR-32 | 읽기 전용 공유 링크 | Should | 대기 | |
| FR-33 | 마감 알림 · 홈 화면 설치 | Could | 대기 | |
| FR-34 | 정확도 평가 스크립트 | Must | 완료 | 1~6회차 측정(2026-12-09, `docs/EVAL.md`). 5회차 Sonnet 재현율 98.3%·정밀도 85.6%·날짜 96.4%로 목표 통과(D30). 6회차(risk 정의에 놓칠 수 있는 기회 추가) Sonnet 재현율 96.7%·정밀도 85.4%·날짜 96.3%, 놓친 마감 0개 유지로 채택(D35). 기본 Sonnet·대체 Haiku(D29). README 개선 전후 표는 전 |
| FR-35 | 할 일 메모 (링크 · 핵심 정보) | Must | 완료 | 데스크톱 패널·모바일 시트, 링크·정보·근거·내 메모(0.5초 자동 저장), E2E 예시 B: 신청 메모에 링크 1개, 참석 메모에 장소·일시 (D36·D37) |
| FR-36 | 쭉이에게 묻기 · 질문과 답변 | Should | 완료 | `/ask`·`/api/chat`(도구 3회, 기본→대체 모델, 하루 30회). 게스트는 브라우저가 보낸 항목·원문, 회원은 서버가 DB에서 읽음(`lib/chat/memberSource.ts`, STEP 10). 횟수 제한은 회원은 계정·게스트는 IP 기준 |
| FR-37 | 챗봇 답변 검증과 출처 | Should | 완료 | 항목 id 실존·인용문 원문 검증·날짜 불일치 1회 재생성, 카드는 저장 데이터로 렌더. eval:chat 공식 19/20(95%)·근거 없는 답 0건, D40 실행 2026-12-10, 채점 고정·D39·D40(참고 카드 코드 검증). 남은 오답 1개는 기간+주제 질문 처리 → D41로 규칙 확정, 재측정은 STEP 15 (`docs/EVAL.md`) |

## v1.0 점검 (2026-12-09)

Must FR의 "확인" 문장(PRD 13장)을 하나씩 대조했다. 근거는 단위·통합(Vitest) 또는 E2E(Playwright) 테스트와 평가(`docs/EVAL.md`)다.

| FR | 확인 문장 요약 | 근거 | 결과 |
|---|---|---|---|
| 01 | 19자 비활성·5,000자 제한·Ctrl+Enter | `NewNotice.test.tsx` | 통과 |
| 02 | 3장 번호·4장째 거부·큰 파일 거부 | `imageRules.test.ts`, `NewNotice.test.tsx`, E2E `new` (한도는 10MB, 11MB도 거부) | 통과 |
| 04 | UTC여도 서울 날짜 기본값 | `dates.test.ts`, `NewNotice.test.tsx` | 통과 |
| 05 | 6번째 요청 429 + 남은 초 | `rateLimit.test.ts`, `route.test.ts` | 통과 |
| 06 | 이미지 5건 글자 일치율 95% | 없음 | **미통과(미측정)** |
| 07 | 예시 A → 7개 | 실제 AI 1회 7개(D21), `route.test.ts` | 통과 |
| 08 | 보정 규칙 테스트·유형 정확도 80% | `classify.test.ts`, EVAL 5회차 98.3% | 통과 |
| 09 | 내일·이번 주 금요일·다음 주 화요일·1월 5일·요일 불일치 | `dates.test.ts` | 통과 |
| 10 | 정확·공백·따옴표 일치, 없으면 null | `evidence.test.ts` | 통과 |
| 11 | 조건별 needsReview, [맞아요] 후 false | `review.test.ts`, E2E `result` | 통과 |
| 12 | 2회 실패 → 오류 문구·[다시 시도]·입력 보존 | `client.test.ts`, `route.test.ts`, `NewNotice.test.tsx`, E2E `new` | 통과 |
| 13 | 단계 표시 순서·완료 후 결과 화면 | `StageSteps/AnalyzingView.test.tsx`, E2E `new` | 통과 |
| 14 | 1280px 2단·390px 탭·카드 순서 | E2E `result` (두 크기) | 통과 |
| 15 | 카드↔원문 양방향 강조 | `highlight.test.ts`, E2E `result` | 통과 |
| 16 | 수정·삭제·추가 반영, 5초 되돌리기 | `items.test.ts`, `NoticeResult.test.tsx` | 통과 |
| 17 | 저장 후 새로고침 유지, 뒤로 가기 확인 | `NoticeResult.test.tsx`, E2E `result` | 통과 |
| 18 | 정렬 순서 | `sort.test.ts` | 통과 |
| 19 | D-1·지남 | `dday.test.ts` | 통과 |
| 20 | 홈 체크 → 결과 화면·새로고침 유지 | E2E `home` | 통과 |
| 21 | 12/9 막대 2·12/10 막대 1·날짜 목록 | E2E `home` (두 크기) | 통과 |
| 22 | 삭제 → 목록에서 사라짐·되돌리기 | E2E `home` | 통과 |
| 23 | 첫 화면 → 예시 → 결과 30초 | E2E `home` | 통과 |
| 24 | 저장↔읽기 왕복·깨진 JSON | `local.test.ts` | 통과 |
| 28 | 초기화 후 새로고침하면 빈 상태 (게스트) | E2E `home`, `v1` | 통과 (회원 탈퇴는 Should) |
| 29 | .ics 표준 형식·구글 링크에 제목·시간 | `lib/calendar/*.test.ts`, `NoticeResult.test.tsx`, E2E `v1` | 통과 (구글 화면 자체는 사람이 확인: `docs/DEPLOY.md`) |
| 34 | 한 명령으로 20건 채점·통과 여부 | `eval/*.test.ts`, EVAL 5회차 | 통과 |
| 35 | 예시 B 링크·정보, 원문에 없는 주소 숨김 | `links.test.ts`, `MemoBody`, E2E `result` | 통과 |

비기능 점검
- 아이콘 버튼 `aria-label`: E2E `v1`(360px)이 홈·던지기·결과·달력의 이름 없는 버튼·링크·입력이 0개인지 확인한다.
- 키보드만으로 던지기 → 결과 → 저장: E2E `v1`(Ctrl+Enter, Tab으로 [저장]에 닿아 Enter).
- 대비: `muted`(3.4:1)와 유형 색 글자(마감 3.9·놓치면 3.4)가 4.5:1에 못 미쳐 글자용 색을 따로 뒀다(`docs/DESIGN.md` "접근성 보정"). `app/globals.test.ts`가 대비를 계산해 지킨다.
- 모바일 360px: E2E `v1`이 홈·던지기·결과·달력에서 가로 넘침 0을 확인한다.

로그인과 클라우드 저장 (STEP 10)
- 완료(2026-12-10): 마이그레이션 `001`·`002`, RLS, `lib/store/{supabase,supabaseDb,migrate,rows,contract}.ts`, `getRepository()`, `proxy.ts`, `/auth/callback`, 로그인 모달·`AccountMenu`·`SaveHint`·`MigratePrompt`, 설정 화면과 `/api/account/delete`, 챗봇 회원 경로, `vercel.json`(icn1), `docs/DEPLOY.md`. 결정 D42~D46.
- 실제 Supabase로 확인한 것: 가입 시 profiles 자동 생성, 저장·읽기 왕복, 항목·공지 수정, 다른 사용자 조회·수정·삭제 불가, 남의 user_id insert 거절, 공지와 다른 user_id 항목 거절(복합 FK), 빠진 항목 삭제, 공지 삭제 시 항목 연쇄 삭제, 사용자 삭제 시 profiles 연쇄 삭제.
- 구글 로그인 실제 확인 완료(2026-12-10, 사용자 확인): 로컬(localhost:3000)과 배포(sowhat-notice.vercel.app) 모두 성공. 배포에서 처음 막힌 원인은 Vercel `NEXT_PUBLIC_SUPABASE_URL` 끝에 `/rest/v1/`이 붙어 있던 것이었고, 고친 뒤 Redeploy해서 해결했다. `docs/DEPLOY.md`에 주의를 적었다.
- 이메일 매직 링크는 아직 확인하지 못했다: Supabase 기본 메일 서버의 발송 한도(429 `over_email_send_rate_limit`) 때문이다. 한도가 풀리거나 커스텀 SMTP를 연결한 뒤 확인한다.
- 확인하지 못한 것: 실제 이메일 매직 링크 수신, `rls.sql`(SQL Editor 실행 결과는 사용자가 확인), 탈퇴 API의 실제 호출(단위 테스트로만 확인), 캘린더 동기화·공유 버튼의 로그인 게이트(그 버튼은 FR-30·32에서 생긴다. `requireLogin()`만 준비).
- 모의로만 시험한 것: 로그인 화면 E2E(`e2e/login.spec.ts`)는 가짜 Supabase 주소로 요청을 가로채서 확인했다.
- 검증(2026-12-10): typecheck 0 · lint 0 · vitest 76파일 911개 통과 · build 0 · E2E 81 통과·1 건너뜀(기존 `v1.spec.ts` 360px 데스크톱 건)·flaky 0·종료 코드 0. 첫 E2E에서 6건 실패(첫 저장 안내가 토스트와 같은 `role=status`, 로그인 확인 전 화면을 비워 `/dev/ui`가 200)를 고친 뒤 다시 돌렸다(D47).

PDF · Word 입력 (STEP 12, D48)
- 완료(2026-12-10): `lib/files/{rules,docx,budget,read}.ts`, `components/notice/FileInput.tsx`, `NewNotice` 파일 탭 연결, `/api/analyze`의 `source=pdf`(이미지 5장·합계 3.5MB), `analyze` 클라이언트의 `source`, `e2e/file.spec.ts`와 `e2e/fixtures/files.ts`(코드로 만든 진짜 PDF·docx).
- 방식: 파일을 서버로 보내지 않는다(Vercel 4.5MB 제한). 글자 파일은 text로, 스캔 PDF는 쪽을 JPEG로 그려 기존 이미지 경로로 보낸다. 서버의 쪽별 글자 읽기는 기존 `transcribe`의 병렬 처리를 그대로 쓴다.
- 결정(사용자): 스캔 PDF 5쪽(45초 안에 글자 읽기를 끝내려고), 글자와 스캔 쪽이 섞이면 전체를 이미지로, `pdfjs-dist` 사용.
- 실제로 확인한 것: 빌드한 앱(`next build && next start`)의 실제 브라우저에서 pdf.js가 **진짜 Worker로** 떴고(`page.on("worker")`), 글자 PDF 추출(링크 주소 포함)·스캔 3쪽 JPEG 렌더링(합계 3.5MB 이내)·표 있는 docx·6쪽 스캔/11쪽/.hwp/10MB 초과/깨진 PDF 안내를 데스크톱·모바일 모두 통과했다.
- 배포 사이트에서 실제 AI로 확인(2026-12-10, 사용자): 한글 텍스트 PDF, 한글 스캔 PDF 3쪽, 표·링크가 있는 docx를 던져 모두 정상 동작했다. 이로써 Vercel 배포본의 worker 동작, 실제 AI의 스캔 PDF 읽기(3쪽), 한글 PDF가 확인됐다. 항목별 정확도 수치는 재지 않았다.
- 아직 확인하지 못한 것: 암호가 걸린 PDF(단위 테스트의 모의로만 확인, 진짜 암호 PDF 없음), 5쪽 스캔본의 45초 안 처리 시간(3쪽까지만 시험), `.docx`의 머리글·각주.
- 검증(2026-12-10): typecheck 0 · lint 0 · vitest 80파일 974개 통과 · build 0 · E2E 95 통과·1 건너뜀(기존 `v1.spec.ts` 360px 데스크톱 건)·flaky 0·종료 코드 0.
- 알려진 한계: 스캔 PDF 쪽 이미지는 3.5MB에 맞추려고 최대 1,000px까지 줄어, 작은 글씨가 많은 쪽은 글자 읽기가 흐려질 수 있다.

개인정보처리방침 (구글 OAuth 앱 게시용, 사용자 요청 · PRD 밖)
- 완료(2026-12-10): `app/privacy/page.tsx`(정적 서버 컴포넌트, 로그인·JS 없이 읽힘), `components/PrivacyLink.tsx`, 홈 맨 아래 링크(빈 상태·불러오는 중·목록 모두에서 보임), 로그인 모달 링크(새 탭, 입력 중인 내용 보존).
- 방침에 쓴 것: 수집 정보(구글 이메일·이름, 저장하는 공지 텍스트와 할 일), 이용 목적, AI 분석을 위한 Anthropic API 전송(원본 이미지·파일은 저장 안 함, 서버 기록에 공지 내용 없음), 보관과 삭제(탈퇴 시 즉시), 게스트는 브라우저에만 저장, 문의 `jeaeun02@gmail.com`. 코드와 맞는지 확인한 것: 로그인 범위는 이메일·프로필뿐(D42), 탈퇴는 `auth.admin.deleteUser` + cascade, 분석 로그는 글자 수·시간 등만.
- 방침은 지금 동작 기준이다. 구글 캘린더 자동 동기화(FR-30)를 만들면 요청 권한과 토큰 저장(`calendar_links`)을 방침과 구글 동의 화면에 함께 반영해야 한다.
- 검증(2026-12-10): typecheck 0 · lint 0 · vitest 81파일 983개 통과 · build 0 · E2E 100 통과·1 건너뜀(기존 `v1.spec.ts` 360px 데스크톱 건)·**flaky 1**(`result.spec.ts:140` 데스크톱, `/new`로의 첫 `page.goto`가 30초 타임아웃, 재시도 2.4초 통과, 이번 변경과 무관해 보이나 원인은 확인하지 못함)·종료 코드 0.
- 아직 확인하지 못한 것: 배포 주소(`https://sowhat-notice.vercel.app/privacy`)에서의 열림(푸시 뒤 확인), 구글 심사 통과 여부, 방침 문구의 법적 검토(개인 프로젝트용 안내 수준).

## 다음 단계 메모

STEP 4 평가에서 볼 것
- 예시 A 실제 결과(2026-12-09, claude-sonnet-5-5, 8.2초): 7개. 기대 결과(D21)와 유형별 개수가 같다. 근거 위치 7개 모두 원문과 일치, 확인 필요 0개. 그 뒤 프롬프트 예시에 7번째 항목을 넣고 max_tokens를 바꾼 상태는 실제 호출로 확인하지 않았다
- **예시 A는 STEP 4 평가 세트에서 제외한다.** 프롬프트의 예시(few-shot)라서 모델이 정답을 보고 푸는 셈이다
- 응답 상한(D22·D23): 4,000토큰에서 잘리면 추출은 `TOO_MANY_ITEMS`, 이미지 글자 읽기(장당)는 `TEXT_TOO_LONG`
- 45초 제한(D20)은 글자 읽기와 추출을 합친 것이라, 글자가 많은 이미지는 504가 날 수 있다. 이미지 평가에서 시간을 본다
- 이미지 받아 적기는 실제 호출로 확인한 적이 없다

화면을 만들 때(STEP 6) API에서 챙길 것
- 오류는 HTTP 상태(시작 전)와 스트림의 `{stage:"error"}` 줄(분석 중) 두 곳에서 온다. 둘 다 `message`를 보여 준다 (D18, `lib/ai/protocol.ts`)
- 이미지는 `resizeImage`로 줄여 보낸다. 배포(STEP 9) 전에 호스팅의 요청 본문 크기 제한을 확인한다

화면을 만들 때(STEP 7·8) 저장소에서 챙길 것
- 101번째 저장은 자동 삭제 없이 `NoticeLimitError`로 거절한다. `oldest`로 가장 오래된 공지를 안내한다 (PRD 11장)
- `recovered`가 true면 깨진 데이터를 `sowhat:backup`으로 옮겼다는 안내를 한 번 보여 주고 `acknowledgeRecovery()`를 부른다
- 되돌리기 5초 토스트는 화면에서 만든다. `useNotices`는 마지막 삭제 1건만 보관한다
- `clearAll()` 뒤에는 화면을 새로 불러온다 (같은 탭에는 storage 이벤트가 오지 않는다)

디자인 시스템 (DESIGN.md 1~8장)
- 완료: `@theme` 색상 토큰·애니메이션, Pretendard(next/font/local), `.marker`·`.ruled`·동작 줄이기, `components/ui` 17개(Button·Chip·SegmentedControl·ItemCard·Stamp·TypeLabel·Marker·NoteCard·ProgressBar·Ring·Tile·Toast·BottomSheet·SidePanel·Mascot·Skeleton·EmptyState), 개발 전용 쇼케이스 `/dev/ui`, 접근성 테스트, 1280·390 스크린샷(`e2e/screenshots/`). 결정은 D31.
- 아직 없음: 화면(홈·결과 등)에 연결, 파비콘·PWA 아이콘(쭉이), 쭉이 로딩 화면.

던지기와 분석 중 화면 (STEP 6, D33)
- 완료: `app/new` → `components/notice/{NewNotice,AnalyzingView,StageSteps,ImageInput,NoticeDateChip}`, `lib/client/{analyze,pending,imageRules}`, `lib/examples.ts`, `formatMonthDay`. 오류는 서버 `message` 그대로, 입력 보존.
- 검증: 통합 테스트(19자 비활성·5,001자째 거부·4번째 이미지 거부·API 실패 시 입력 유지 등), E2E(desktop·mobile, `/api/analyze` 모의).
- 실제 AI 1회(예시 B): 약 9.5초에 6개 항목, 단계 표시는 처음부터 "할 일 찾기"(텍스트), 끝나기 직전 "근거 확인"으로 바뀜. 분석 중 화면에서 `extract` 이벤트는 텍스트 입력일 때 화면 변화가 없다.
- 아직 없음: 결과 화면(STEP 7)에서의 저장, 이미지 실제 AI 확인.
- 보완(D34): 단계별 최소 0.4초 표시(동작 줄이기면 즉시), 스크린샷 저장소 제외. 실제 AI 이미지 1회(16.png): 글자 읽기 → 할 일 찾기(약 3.0초) → 근거 확인(약 11.3초) 순서로 바뀌고 5개 항목, 약 11.8초.

결과 화면 (STEP 7, D36)
- 완료: `app/notice/[id]` → `components/notice/{NoticeResult,NoticeHeader,SourcePane,ItemGroups,ItemEditor,MemoBody,MemoPanel,useLeaveGuard}`, `hooks/useNoticeDraft`, `lib/core/{highlight,items}`, `lib/client/flash`, `FlashToast`.
- 실제 AI(2026-12-09): 예시 A 10.6초 7개(마감1·할 일4·놓치면1·금지1), 근거 하이라이트 7곳, 카드↔원문 7/7. 예시 B 6.7~7.5초 7개, 링크 1개(구글폼)는 신청 카드에 나왔고, 장소·특강 일시는 "특강 참석" 카드에, 일시·신청 방법·정원은 "특강 신청" 카드에 나뉘었다. 이 배분이 더 자연스러워 확인 기준을 바꿨다(D37).

홈 (STEP 8)
- 완료: `app/page.tsx` → `components/home/*`, `lib/core/{home,calendar}`, `lib/exampleResult`. 결과 화면은 `?item=`으로 오면 그 근거 하이라이트로 스크롤, 예시 결과 표시를 추가했다.
- 기준: 이번 주는 서울 월~일. "오늘 끝낼 일"은 오늘 마감인 안 끝낸 마감·할 일. 달력 막대는 마감 유형 + 일시가 있는 항목만. 로그인 전이라 인사에 이름을 붙이지 않는다(`name?` 자리만 열어 둠).
- 실제 AI(2026-12-09): 예시 A 7개, 예시 B 7개로 저장해 홈 목록·달력·완료 체크·빈 상태를 1280·390px로 확인했다.
- 아직 없음: 달력 칸의 "지남" 별도 표시(날짜 목록에서는 도장으로 보임).

다음 버전 메모
- **STEP 15에서 `npm run eval`과 `npm run eval:chat`을 최종 1회씩 새로 돌려 공식 수치를 확정한다.** 챗봇은 D41(기간+주제 질문은 topic) 반영 뒤 아직 새로 재지 않았다. 지금 공식 수치(19/20)는 D40 실행값이다.
- 챗 답은 글자 단위가 아니라 단계(찾는 중→정리 중)만 스트리밍한다. 검증 전 문장을 보여 주지 않으려는 것이다.
- Vercel 요청 본문 4.5MB 제한 — STEP 12에서 브라우저 추출 방식으로 해결했다(D48). 이미지 경로의 합계 용량은 PDF 쪽 이미지에만 3.5MB 상한을 둔다. 일반 이미지(최대 3장, 2,000px·품질 0.85)의 합계 용량은 이번에 확인하지 않았다. 사진이 크면 4.5MB를 넘을 수 있어 STEP 15 점검에서 볼 것.
- 단톡 캡처에서 다른 사람에게 배정된 할 일 구분 (16번 사례)

캘린더 구독 링크 (STEP 11 파트 A, FR-31, D49)
- 만든 것: 토큰(영숫자 32자)·피드 순수 함수와 단위 테스트, 피드 라우트(모의 DB로 user_id 거름·404 동일·503 시험), 토큰 읽기·다시 만들기(`lib/store/calendarLink.ts`), 설정 화면 영역과 컴포넌트 테스트, E2E 2건(비로그인 게이트, 모르는 토큰 응답).
- 검증: typecheck 0 · lint 0 · vitest 86파일 1008개 통과 · build 0 · E2E 103 통과·1 건너뜀·flaky 2(둘 다 `/dev/ui` 쇼케이스: 토스트·시트 ESC, 완료 줄 긋기. 재시도로 통과, 이번 변경과 무관한 화면) · 종료 코드 0.
- 배포에서 직접 확인(2026-12-10, 사용자): 설정에 구독 주소가 보이고, 브라우저에서 `.ics`가 열리고, 아이폰·구글 캘린더에서 구독해 마감 일정이 보이고, 링크를 다시 만들면 이전 주소가 404가 된다.

구글 캘린더 자동 동기화 (STEP 11 파트 B, FR-30, D50)
- 먼저 고친 것: `/dev/ui` 쇼케이스 E2E flaky 2건(토스트·시트 ESC, 완료 줄 긋기). 원인은 개발 서버에서 서버가 그린 화면은 보여도 React가 아직 이벤트를 연결하지 않은 때 누른 클릭이 사라지는 것이었다(실패 화면: 토스트가 안 뜸, 체크해도 줄이 안 그어짐). 수정 전 같은 테스트를 `--repeat-each=6`으로 돌리면 72번 중 4번 실패하고, 버튼에 React 속성이 붙을 때까지 기다리게 한 뒤에는 72번 모두 통과했다.
- 만든 것: 마이그레이션 `003_calendar_sync.sql`(동기화 상태 열), `lib/server/{crypto,notices}.ts`, `lib/server/gcal/{google,sync,disconnect,env}.ts`, `lib/calendar/{gcal,syncStatus}.ts`, API 7개(`connect`·`callback`·`status`·`sync`·`disconnect`·`reminders`·`cron`), `vercel.json` 크론(하루 1번), `lib/client/calendarSync.ts`(저장소 쓰기 뒤 1.5초 모아 요청), 설정 화면 `CalendarConnect`, 탈퇴 시 전용 캘린더·권한 정리, `/privacy`와 `docs/DEPLOY.md`(1-2, 2-3) 갱신. 구독 피드 라우트는 `lib/server/notices.ts`를 함께 쓴다.
- 보안 확인(자동 테스트): state 서명·10분 만료·같은 브라우저 쿠키·현재 로그인 사용자 일치, 토큰은 암호문(`v1.`)만 저장, 다른 사이트의 POST 403, 비로그인 401, 크론은 `CRON_SECRET`이 없거나 틀리면 401(비밀 값이 비어 있어도 거절), 요청에 다른 사용자 id를 실어도 세션의 사용자만 처리.
- 검증: typecheck 0 · lint 0 · vitest 95파일 1098개 통과 · build 0 · E2E 113 통과·1 건너뜀·flaky 0 · 종료 코드 0.
- 배포에서 직접 확인(2026-12-10, 사용자): 구글 캘린더 연결 성공, 전용 캘린더 "그래서 뭐 해?"와 마감 일정이 생겼다. 연결 때 구글의 "확인하지 않은 앱" 경고 화면이 나왔고 [고급] → [이동]으로 진행했다. 설정 화면 안내 문구는 이 화면에 맞게 다듬었다(`TRIAL_NOTICE`). 확인되지 않은 앱은 새 사용자 100명 제한이고 이 한도는 프로젝트 전체 기간에 적용되며 초기화되지 않는다는 점이 구글 문서로 확인되어 `DEPLOY.md`에 반영했다.
- 아직 확인하지 못한 것: 마감을 고치거나 완료했을 때 구글 일정이 따라오는지(전달받은 확인 메시지에 결과가 비어 있어 기록하지 않았다), 삭제 반영, 구글 연결 화면에서 거절했을 때 `denied`, 크론의 Vercel 등록, 권한 철회 뒤 "다시 연결", 연결 해제 시 전용 캘린더 삭제. 구글 API 호출의 자동 테스트는 모두 모의다.

구글 캘린더 시각·완료 버그 (사용자 확인으로 발견, FR-30)
- 증상: ① 연결 직후 마감 19:00 항목이 구글에 오전 9:30~10:00으로 들어갔다가 완료 체크 뒤 오후 6:30~7:00으로 바로잡힘. ② 완료 체크 뒤 20초 넘게 기다려도 제목에 "✓"가 안 붙음.
- 코드로 확인한 것: 만들 때(POST)와 고칠 때(PUT)는 같은 함수(`desiredEvents`)가 만든 같은 본문을 보낸다. `TZ=UTC`·`America/Los_Angeles`·`Asia/Seoul`로 테스트를 돌려도 서울 19:00 마감은 18:30~19:00으로 나와서, 서버 시간대 때문에 생기는 문제는 아니었다. 그래서 9시간 차이의 **원인은 코드만으로 확정하지 못했다.**
- 고친 것(원인 확정 전 방어): ① 시각에 `+09:00` 오프셋을 붙여 구글이 `timeZone`을 어떻게 읽어도 같은 순간이 되게 했다. ② 동기화가 한 번에 끝나지 않고 차이가 없어질 때까지(최대 3번) 다시 읽고 맞춘다. 동기화 도중 항목이 바뀌거나 동기화가 겹치면 먼저 읽은 낡은 값이 나중에 쓰여 완료 표시를 덮을 수 있었다(테스트로 재현: 수정 전 실패, 수정 후 통과).
- 테스트: "서울 19:00 마감 → 18:30~19:00 +09:00 Asia/Seoul"을 만들기(POST)·고치기(PUT)·409 되살리기 세 경로에, 동기화 도중 완료로 바뀌는 경우와 무한 반복 방지에 추가. 세 시간대에서 모두 통과.
- 아직 확인하지 못한 것: 실제 구글에서 두 증상이 사라졌는지(배포 뒤 사용자 확인). 사라지지 않으면 원인이 다른 곳(예: 구독 링크로 추가한 `.ics` 캘린더의 일정과 헷갈렸을 가능성 — 구글은 구독 캘린더를 몇 시간에 한 번만 갱신해서 완료 "✓"가 늦게 보인다)에 있으므로, 일정이 어느 캘린더에 있는지와 Vercel 로그를 함께 봐야 한다.
- 검증: typecheck 0 · lint 0 · vitest 95파일 1103개 통과 · build 0 · E2E 113 통과·1 건너뜀·flaky 0 · 종료 코드 0.
