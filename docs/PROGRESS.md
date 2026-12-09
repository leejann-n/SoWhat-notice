# 진행 상황

상태: 대기 / 진행 / 완료. 작업이 끝날 때마다 갱신한다.

| FR | 이름 | 우선순위 | 상태 | 메모 |
|---|---|---|---|---|
| FR-01 | 텍스트 입력 | Must | 완료 | `/new` 화면·통합·E2E (결과 화면 연결은 STEP 7) |
| FR-02 | 이미지 입력 | Must | 완료 | 끌어다 놓기·선택·붙여넣기, 1~3장 미리보기 |
| FR-03 | PDF · Word 파일 입력 | Should | 대기 | |
| FR-04 | 공지 날짜 지정 | Must | 완료 | 날짜 칩, 비우면 오늘 |
| FR-05 | 입력 검증과 호출 제한 | Must | 진행 | /api/analyze 서버 검증·IP 제한(메모리)과 테스트 |
| FR-06 | 이미지 · 스캔 문서 글자 읽기 | Must | 진행 | transcribe 구현, 모의 테스트만. 실제 이미지 확인은 STEP 4 |
| FR-07 | 구조화 추출 | Must | 진행 | API·프롬프트 구현. 예시 A 실제 호출 1회 7개 = 기대 결과 (D21) |
| FR-08 | 항목 유형 분류 | Must | 진행 | lib/core 순수 함수·단위 테스트, 화면 연결 전 |
| FR-09 | 날짜 해석과 검증 | Must | 진행 | lib/core 순수 함수·단위 테스트, 화면 연결 전 |
| FR-10 | 근거 검증 | Must | 진행 | lib/core 순수 함수·단위 테스트, 화면 연결 전 |
| FR-11 | 확인 필요 표시 | Must | 진행 | lib/core 순수 함수·단위 테스트, 화면 연결 전 |
| FR-12 | 실패 처리와 재시도 | Must | 진행 | 서버 재시도(재요청→대체 모델, D27)·45초 제한 완료, [취소]·[다시 시도] 화면 전 |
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
| FR-24 | 게스트 저장 (브라우저) | Must | 진행 | lib/store·useNotices와 테스트, 화면 연결 전 |
| FR-25 | 회원가입 · 로그인 | Should | 대기 | |
| FR-26 | 클라우드 저장 · 기기 간 동기화 | Should | 대기 | |
| FR-27 | 게스트 데이터 옮기기 | Should | 대기 | |
| FR-28 | 데이터 초기화 · 회원 탈퇴 | Must | 진행 | 게스트: 홈 맨 아래 [모든 데이터 지우기] → "지우기" 입력 확인 → clearAll(E2E). 회원 탈퇴 전 |
| FR-29 | 캘린더에 한 번 추가 | Must | 대기 | |
| FR-30 | 구글 캘린더 자동 동기화 | Should | 대기 | |
| FR-31 | 캘린더 구독 링크 (아이폰 · 삼성) | Should | 대기 | |
| FR-32 | 읽기 전용 공유 링크 | Should | 대기 | |
| FR-33 | 마감 알림 · 홈 화면 설치 | Could | 대기 | |
| FR-34 | 정확도 평가 스크립트 | Must | 진행 | 1~6회차 측정(2026-12-09, `docs/EVAL.md`). 5회차 Sonnet 재현율 98.3%·정밀도 85.6%·날짜 96.4%로 목표 통과(D30). 6회차(risk 정의에 놓칠 수 있는 기회 추가) Sonnet 재현율 96.7%·정밀도 85.4%·날짜 96.3%, 놓친 마감 0개 유지로 채택(D35). 기본 Sonnet·대체 Haiku(D29). README 개선 전후 표는 전 |
| FR-35 | 할 일 메모 (링크 · 핵심 정보) | Must | 완료 | 데스크톱 패널·모바일 시트, 링크·정보·근거·내 메모(0.5초 자동 저장), E2E 예시 B: 신청 메모에 링크 1개, 참석 메모에 장소·일시 (D36·D37) |
| FR-36 | 쭉이에게 묻기 · 질문과 답변 | Should | 대기 | |
| FR-37 | 챗봇 답변 검증과 출처 | Should | 대기 | |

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
- 아직 없음: 쭉이에게 묻기·설정 탭(준비 중), 로그인 버튼(STEP 10), 달력 칸의 "지남" 별도 표시(날짜 목록에서는 도장으로 보임).

다음 버전 메모
- 단톡 캡처에서 다른 사람에게 배정된 할 일 구분 (16번 사례)

