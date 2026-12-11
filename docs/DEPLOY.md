# Vercel 배포 가이드 (v1.0)

처음 배포하는 사람도 따라 할 수 있게 클릭 순서대로 적었어요. 배포는 Vercel 화면에서 직접 합니다.

## 0. 준비물

- GitHub 계정과 이 저장소가 올라가 있는 GitHub 저장소
- Vercel 계정 (GitHub로 가입하면 편해요)
- Anthropic API 키 (`console.anthropic.com` → API Keys). **키는 채팅·코드·스크린샷에 붙여 넣지 않아요**

## 1. 환경 변수 (이번에 필요한 것만)

| 이름 | 값 | 설명 |
|---|---|---|
| `ANTHROPIC_API_KEY` | Anthropic 콘솔에서 만든 키 | 서버에서만 써요. `NEXT_PUBLIC_`을 붙이지 않아요 |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | 기본 모델 |
| `ANTHROPIC_FALLBACK_MODEL` | `claude-haiku-5-5` | 기본 모델이 두 번 실패하면 쓰는 대체 모델 |

로그인과 클라우드 저장(Should 단계)을 켜려면 아래 **1-1. Supabase**의 환경 변수 3개도 넣어요. 안 넣으면 로그인 버튼이 보이지 않고 게스트 모드(브라우저 저장)로만 동작해요.
구글 캘린더 자동 동기화(FR-30)를 켜려면 아래 **1-2**의 환경 변수 4개도 넣어요. 안 넣으면 설정 화면이 "관리자 설정이 필요해요"와 함께 **빠진 설정의 이름**을 보여 주고, 구독 링크(FR-31)는 그대로 써요.

### 1-2. 구글 캘린더 동기화 (모두 서버 전용, `NEXT_PUBLIC_` 금지)

| 이름 | 값 | 설명 |
|---|---|---|
| `GOOGLE_CLIENT_ID` | 구글 로그인에 쓰는 OAuth 클라이언트의 **클라이언트 ID** | Supabase에 넣은 것과 같은 값이에요 |
| `GOOGLE_CLIENT_SECRET` | 같은 클라이언트의 **보안 비밀** | 채팅·코드에 붙여 넣지 않아요 |
| `TOKEN_ENCRYPTION_KEY` | 무작위 32바이트(base64) | 구글 refresh token을 암호화하는 키예요. `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`로 만들어요. **잃어버리면 저장된 연결은 풀 수 없어서 모두 다시 연결해야 해요** |
| `CRON_SECRET` | 무작위 문자열 | 하루 1번 도는 크론(`/api/cron/calendar`)을 지키는 값이에요. 위와 같은 방법으로 만들어요. Vercel이 이 값을 자동으로 붙여 크론을 불러요 |

`.env.local`에도 같은 이름으로 넣어요(한 줄에 `이름=값`). 바꾼 뒤에는 Redeploy가 필요해요.

### 1-1. Supabase (로그인·클라우드 저장)

| 이름 | 어디서 복사하나요 | 설명 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 프로젝트 → 왼쪽 아래 **Project Settings(톱니) → API Keys**(또는 Data API)의 **Project URL** | `https://○○○.supabase.co`까지만 넣어요. **뒤에 `/rest/v1/` 같은 경로를 붙이지 않아요** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 같은 화면의 **anon**(또는 **publishable**) 키 | 공개용 키라 브라우저에 보여도 돼요(RLS가 지켜 줘요) |
| `SUPABASE_SERVICE_ROLE_KEY` | 같은 화면의 **service_role**(또는 **secret**) 키 | **서버 전용.** 회원 탈퇴에서만 써요. `NEXT_PUBLIC_`을 붙이거나 채팅·코드에 붙여 넣지 않아요 |

Vercel의 **Environment Variables**에는 위 3개를 하나씩 넣어요(2번 배포 순서의 5단계와 같아요).

## 2. 배포 순서 (클릭)

1. [vercel.com](https://vercel.com)에 로그인해요.
2. 대시보드 오른쪽 위 **Add New… → Project**를 눌러요.
3. **Import Git Repository** 목록에서 이 저장소를 찾아 **Import**를 눌러요. 안 보이면 **Adjust GitHub App Permissions**에서 저장소 접근을 허용해요.
4. **Configure Project** 화면에서 아래처럼 맞춰요.
   - Framework Preset: **Next.js** (자동으로 잡혀요)
   - Root Directory: `./` (저장소 맨 위에 `package.json`이 있으면 그대로 둬요. 하위 폴더에 있으면 그 폴더를 골라요)
   - Build Command: 기본값(`next build`)을 그대로 둬요. 직접 쓰려면 `npm run build`
   - Install Command·Output Directory: 기본값 그대로
5. **Environment Variables**를 펼쳐서 위 표의 3개를 하나씩 넣어요. Name에 이름, Value에 값을 쓰고 **Add**를 눌러요. Environment는 Production·Preview·Development 모두 체크된 채로 둬요.
6. **Deploy**를 눌러요. 1~3분 기다리면 축하 화면과 주소(`https://○○○.vercel.app`)가 나와요.
7. 환경 변수를 나중에 바꿨다면 **Settings → Environment Variables**에서 고친 뒤 **Deployments → 맨 위 배포 → ⋯ → Redeploy**를 해야 반영돼요.

## 2-1. Supabase 설정 순서 (처음 한 번)

1. **데이터베이스 만들기**: SQL은 파일 경로가 아니라 **내용**을 붙여 넣어야 실행돼요. 아래 순서로 파일마다 반복해요.
   1. 저장소의 `supabase/migrations/001_init.sql`을 편집기에서 열어 **내용 전체를 복사**해요(`Ctrl+A` → `Ctrl+C`).
   2. Supabase **SQL Editor → New query**에 **붙여 넣고**(`Ctrl+V`) **Run**을 눌러요. 파일 이름이나 경로를 쓰면 안 돼요.
   3. `Success`가 나오면 다음 파일로 가요: `002_items_unique_id.sql`, `003_calendar_sync.sql`, `004_share_expiry.sql`, `005_cron_runs.sql` 순서대로(번호 순서, 여러 번 실행해도 괜찮아요). 004는 공유 링크의 만료 시각 열을 더해요. **이미 001~003을 실행했다면 004부터** 파일을 열어 내용 전체를 복사해 SQL Editor에 붙여 넣고 Run을 누르면 돼요. 004를 실행하기 전에는 [공유]가 "공유하지 못했어요"로 실패해요. 003은 구글 캘린더 동기화 상태 열을, 005는 크론 실행 기록 표(`cron_runs`)를 더해요. 005를 실행하기 전에도 동기화는 그대로 돌고, 기록만 안 남아요(Vercel Logs에 `[cron] 실행 기록 … 실패`).
2. **보안 확인**: `supabase/tests/rls.sql` 파일의 **내용 전체를 복사해** 새 쿼리에 붙여 넣고 **Run**을 눌러요. 결과에 `RLS OK`가 나오면 통과예요(데이터는 남지 않아요). 오류가 나면 그 문구를 알려 주세요.
3. **로그인 주소 등록**: **Authentication → URL Configuration**에서
   - **Site URL**: `https://sowhat-notice.vercel.app`
   - **Redirect URLs**에 **Add URL**로 두 개를 추가해요: `https://sowhat-notice.vercel.app/**` 와 `http://localhost:3000/**`
   - 미리보기 배포(`○○○-git-○○○.vercel.app`)에서도 로그인하려면 `https://*.vercel.app/**`도 추가해요.
   - Site URL·Redirect URLs에 없는 주소로는 로그인 뒤 돌아오지 못해요(구글·이메일 모두).
4. **이메일 로그인**: **Authentication → Sign In / Providers → Email**이 켜져 있는지 확인해요. 매직 링크 유효 시간(**Email OTP Expiration**)은 기본 3600초(1시간)이고, 앱의 "링크가 만료됐어요" 문구도 이 기준이에요.
5. **구글 로그인**은 아래 **2-2**를 따라 해요. 이메일 로그인만 쓰고 싶다면 건너뛰어도 돼요.
6. **로그인 유지(30일)**: 기본 설정에서는 로그인이 계속 이어져요(자동으로 새 토큰을 받아요). 유료 플랜의 **Authentication → Sessions → Inactivity timeout**을 쓰면 30일로 줄일 수 있어요.

> **이메일 발송 한도 주의**: Supabase 기본 메일 서버는 **시간당 발송 한도가 매우 낮아요**(프로젝트 전체에서 몇 통 수준). 여러 명이 동시에 쓰면 매직 링크가 **오지 않을 수 있어요.** 그래서 로그인 창은 **구글을 맨 위 주 버튼**으로 두고 이메일은 보조로 둬요. 여러 명이 쓰기 전에는 **Authentication → Emails → SMTP Settings**에서 **커스텀 SMTP**(예: Resend, SendGrid, 네이버·구글 SMTP)를 연결해요. 한도에 걸리면 앱이 "메일을 너무 자주 보냈어요… 구글로 계속해 주세요"라고 알려 줘요.

## 2-2. 구글 로그인 연결 (Google Cloud Console)

1. [console.cloud.google.com](https://console.cloud.google.com) → 위쪽 프로젝트 선택 → **새 프로젝트**(이름 예: `sowhat`) → **만들기**.
2. 왼쪽 메뉴 **API 및 서비스 → OAuth 동의 화면**(또는 **Google Auth Platform → 브랜딩**)에서 시작해요. 앱 이름 `그래서 뭐 해?`, 사용자 지원 이메일, 개발자 연락처를 넣고, 대상은 **외부**로 해요. 테스트 중에는 **테스트 사용자**에 본인 이메일을 추가해요.
3. **범위(Scopes)**는 `email`, `profile`, `openid` 기본값만 써요. **캘린더 범위는 넣지 않아요**(캘린더는 FR-30에서 연결할 때 따로 요청해요).
4. **사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**: 유형 **웹 애플리케이션**
   - **승인된 JavaScript 원본**: `http://localhost:3000`, `https://sowhat-notice.vercel.app`
   - **승인된 리디렉션 URI**: `https://○○○.supabase.co/auth/v1/callback` (○○○는 내 Supabase 프로젝트 주소. Supabase의 **Authentication → Sign In / Providers → Google** 화면에 "Callback URL"로 그대로 보여요)
5. 만들면 나오는 **클라이언트 ID**와 **클라이언트 보안 비밀**을 복사해 Supabase의 **Google** 설정에 붙여 넣고 켠 뒤 저장해요(Vercel 환경 변수에는 넣지 않아요).
6. **누구나 로그인하게 하려면 "프로덕션으로 게시"를 해요.** OAuth 동의 화면(또는 대상 메뉴)에서 **앱 게시 / Publish app**을 누르면 테스트 사용자가 아닌 사람도 로그인할 수 있어요. 기본 범위(email, profile, openid)만 쓰면 구글의 앱 검수 없이 바로 게시돼요. 게시 전에는 테스트 사용자로 추가한 사람만 로그인돼요.

## 2-3. 구글 캘린더 연결 (Google Cloud Console, 2-2에서 만든 같은 프로젝트)

1. [console.cloud.google.com](https://console.cloud.google.com)에서 2-2의 프로젝트를 골라요.
2. **API 및 서비스 → 라이브러리**에서 `Google Calendar API`를 검색해 **사용**을 눌러요.
3. **Google Auth Platform → 데이터 액세스(또는 OAuth 동의 화면 → 범위)**에서 **범위 추가 또는 삭제**를 눌러요. `Google Calendar API`의 `.../auth/calendar.app.created`(이 앱이 만든 캘린더만 만들고 관리)를 체크하고 **업데이트 → 저장**해요. 민감한 범위 목록에 나타나요.
4. **사용자 인증 정보 → 2-2에서 만든 OAuth 클라이언트 ID**를 열어 **승인된 리디렉션 URI**에 두 개를 더 추가하고 **저장**해요(기존 Supabase 주소는 그대로 둬요).
   - `https://sowhat-notice.vercel.app/api/calendar/callback`
   - `http://localhost:3000/api/calendar/callback`
5. 이 클라이언트의 **클라이언트 ID·보안 비밀**을 Vercel 환경 변수 `GOOGLE_CLIENT_ID`·`GOOGLE_CLIENT_SECRET`에 넣고, `TOKEN_ENCRYPTION_KEY`·`CRON_SECRET`도 넣은 뒤 Redeploy해요.
6. 앱이 이미 **프로덕션으로 게시**돼 있어도 민감한 범위는 구글의 앱 확인을 받기 전까지 **"Google에서 확인하지 않은 앱"** 경고 화면이 나와요. 연결할 때 **고급 → 이동**을 눌러 진행해요. **확인되지 않은 앱은 새 사용자를 100명까지만 받을 수 있어요. 이 한도는 프로젝트 전체 기간에 걸쳐 적용되고 초기화되지 않아요**(구글 문서로 확인함). 로그인했다 지운 사용자도 이미 센 숫자예요. 한도가 다 차면 새 사용자는 연결할 수 없고 구독 링크를 써야 해요. 구글에 확인을 신청하려면 동의 화면에 범위 사용 이유와 시연 영상이 필요해요.
7. 크론은 `vercel.json`에 하루 1번(한국 시각 새벽 3시) 설정돼 있어요. Hobby 요금제는 하루 1번만 허용돼요. **Settings → Cron Jobs**에서 등록됐는지 확인해요. 저장·설정 화면을 열 때도 바로 따라잡아요.
   - **실행 기록**: Hobby는 Vercel 로그를 1시간만 보관하므로 크론은 실행할 때마다 Supabase `cron_runs`에 한 줄을 남겨요. SQL Editor에서 `select started_at, finished_at, outcome, http_status, users_total, ok, error, reconnect, left_over, error_codes from cron_runs order by started_at desc limit 10;`으로 봐요. `outcome`: `ok`(전부 성공) · `partial`(일부 실패·남음; `error_codes`에 코드별 수) · `running`(끝나지 않음, 시간 초과로 끊겼을 수 있어요) · `list_failed`(사용자 목록을 못 읽음) · `not_configured`(구글 설정 없음) · `unauthorized`/`no_secret_configured`(크론이 불렀는데 401; 후자는 서버에 `CRON_SECRET`이 없다는 뜻). 행이 아예 없는 날은 Vercel이 부르지 않은 거예요. 토큰·비밀 값·사용자 id·오류 메시지는 남기지 않아요.
   - **메모(2026-12-10)**: Vercel 화면이 Cron Jobs를 **Legacy**로 표시하고 **Schedules**로 옮기라고 안내해요. 지금은 `vercel.json`의 `crons` 방식 그대로 쓰고(등록은 Active로 확인함), 아직 바꾸지 않았어요. 옮길 때는 Vercel의 Schedules 안내를 따르고, 크론이 부르는 주소(`/api/cron/calendar`)와 `CRON_SECRET` 확인 방식이 그대로 맞는지 다시 확인해요.

## 3. 주의 사항

- **호출 제한은 메모리 기반이에요.** 분당 5회 제한(FR-05)을 서버 메모리에서 세기 때문에, Vercel이 인스턴스를 여러 개 띄우면 **인스턴스마다 따로 세요.** 같은 IP가 제한보다 많이 호출할 수 있어요. 막아 주는 건 아래 지출 한도예요. 제대로 막으려면 다음 버전에서 Upstash 같은 공유 저장소로 옮겨야 해요.
- **지출 한도를 걸어 뒀어요.** Anthropic 콘솔에서 월 지출 한도 **US$20**, 알림 **US$10**을 설정했어요. 한도에 닿으면 분석이 실패하고, 화면에는 "AI가 잠시 응답하지 않아요" 문구가 나와요(예시 체험은 미리 저장한 결과로 대신 보여 줘요). 콘솔에서 한도가 켜져 있는지 배포 전에 한 번 더 확인해요.
- **분석 시간 제한:** `/api/analyze`는 최대 60초(`maxDuration = 60`)로 설정돼 있고 앱 안에서는 45초에 끊어요. Vercel 요금제에 따라 허용되는 최대 시간이 달라요. 배포 후 로그에 `504`가 보이면 먼저 이걸 확인해요.
- **요청 크기:** Vercel 함수는 요청 본문이 약 4.5MB를 넘으면 받지 않아요. 이미지는 보내기 전에 줄이지만, **큰 이미지 3장을 한꺼번에 올리면 넘을 수 있어요.** 아래 확인 목록에서 이미지 3장도 한 번 시험해요.
- **게스트는 브라우저에만 저장돼요.** 로그인하지 않으면 각자의 브라우저(localStorage)에 있어서 기기를 바꾸면 보이지 않아요. 로그인하면 공지 텍스트와 항목이 내 계정(Supabase)에 저장돼 어디서든 보여요. 업로드한 이미지·파일은 어느 쪽이든 저장하지 않아요.
- **함수 실행 지역은 서울(`icn1`)이에요.** 저장소 맨 위 `vercel.json`의 `regions`로 지정했고, Supabase 프로젝트도 Seoul 지역이라 응답이 빨라요.
- **회원 탈퇴는 서버가 서비스 키로 처리해요.** `SUPABASE_SERVICE_ROLE_KEY`가 없으면 탈퇴가 실패해요("탈퇴하지 못했어요").
- `.env.local` 파일은 GitHub에 올리지 않아요(`.gitignore` 처리됨). 키가 노출됐다면 콘솔에서 바로 지우고 새로 만들어요.

## 4. 배포 후 확인할 것

배포 주소를 열고 하나씩 체크해요.

- [ ] **휴대폰**에서 첫 화면 → [예시 공지로 체험하기] → [쭉 정리하기] → 결과 화면까지 (30초 안)
- [ ] **PC**에서 같은 흐름. 카드를 눌러 원문 하이라이트가 움직이고, [저장] 뒤 홈에 카드가 보여요
- [ ] `/dev/ui` 주소가 **404**예요 (개발용 쇼케이스가 배포에 열려 있으면 안 돼요)
- [ ] **실제 공지 하나** 붙여 넣고 정리해요(AI를 실제로 호출해요). 마감·할 일이 나오고 카드를 누르면 근거가 강조돼요
- [ ] 결과 화면 [📅 캘린더] → **구글 캘린더**를 누르면 제목·시간이 채워진 추가 화면이 열려요
- [ ] [📅 캘린더] → **애플·삼성 캘린더 (.ics)**를 누르면 파일이 내려받아져요. 아이폰 Safari에서는 캘린더 추가 창이 떠요
- [ ] 이미지 공지 1장(가능하면 3장)을 올려 정리돼요
- [ ] Vercel **Logs**에 `ANTHROPIC_API_KEY` 값이나 공지 본문이 찍혀 있지 않아요
- [ ] 홈 맨 아래 [모든 데이터 지우기]로 초기화하면 빈 상태가 돌아와요
- [ ] **로그인**: 헤더 [로그인] → [구글로 계속하기]로 로그인돼요. 오른쪽 위에 이니셜 아바타가 보이고 메뉴에 [설정]·[로그아웃]이 있어요
- [ ] **이메일 로그인**: [이메일로 계속하기]로 링크를 받아 눌러요(받은 편지함이나 스팸함 확인). 오래된 링크를 누르면 "링크가 만료됐어요" 안내가 떠요
- [ ] 로그인 전에 저장한 공지가 있으면 "공지 N개를 내 계정으로 옮길까요?"가 떠요. [옮기기] 뒤 다른 기기에서 로그인하면 같은 목록이 보여요
- [ ] **설정 → 회원 탈퇴**(테스트 계정으로): "탈퇴"를 입력하면 계정과 공지가 지워지고, 같은 계정으로 다시 로그인하면 빈 상태예요

## 5. 문제가 생기면

| 증상 | 확인할 것 |
|---|---|
| 빌드가 실패해요 | Vercel **Deployments → 실패한 배포 → Build Logs**의 첫 오류. 로컬에서 `npm run build`가 되는지 |
| "AI가 잠시 응답하지 않아요"만 나와요 | 환경 변수 이름 오타, Anthropic 콘솔의 지출 한도·키 상태, 모델 이름 |
| 이미지에서만 실패해요 | 요청 크기(4.5MB) 제한, 업로드 이미지 수를 줄여 보기 |
| 504가 나와요 | 함수 최대 시간, 글자가 아주 많은 이미지 |
| 로그인 뒤 엉뚱한 주소로 가거나 돌아오지 못해요 | Supabase **URL Configuration**의 Site URL·Redirect URLs, 구글 **승인된 리디렉션 URI** |
| 구글 로그인에서 "액세스 차단됨"이 나와요 | OAuth 동의 화면이 테스트 상태예요. 테스트 사용자에 추가하거나 **프로덕션으로 게시**해요 |
| 매직 링크 메일이 안 와요 | 스팸함, Supabase 기본 메일 한도(위 주의), 커스텀 SMTP 연결 |
| 구글 로그인이 실패하거나 Supabase 요청이 이상한 주소로 가요 | `NEXT_PUBLIC_SUPABASE_URL`이 `https://○○○.supabase.co`까지만인지 확인해요. 끝에 `/rest/v1/`이 붙어 있으면 지우고 Redeploy해요(실제로 겪은 일이에요) |
| 설정에서 "관리자 설정이 필요해요"가 나와요 | 그 아래 **"빠진 설정: …"** 에 적힌 이름을 Vercel에 넣어요. `TOKEN_ENCRYPTION_KEY(형식 오류)`면 값이 32바이트 base64가 아니에요(`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`로 다시 만들어요). 넣은 뒤 Redeploy해요. 이 문구가 없고 [구글 캘린더 연결] 버튼이 보이면 서버 설정은 있고 아직 연결만 안 한 거예요 |
| 구글 화면에서 `redirect_uri_mismatch`가 나와요 | 2-3의 4번: 승인된 리디렉션 URI에 `/api/calendar/callback` 주소가 정확히 있는지(끝 슬래시 없이) |
| 연결했는데 "동기화가 잠시 안 됐어요"가 계속돼요 | Calendar API 사용 설정(2-3의 2번), `003_calendar_sync.sql` 실행 여부, Vercel Logs의 `/api/calendar/sync` |
| 로그인 버튼이 안 보여요 | `NEXT_PUBLIC_SUPABASE_URL`·`NEXT_PUBLIC_SUPABASE_ANON_KEY`가 비어 있어요(바꾼 뒤 Redeploy) |
| 로그인은 되는데 저장이 안 돼요 | `001_init.sql`·`002_items_unique_id.sql` 실행 여부, `rls.sql` 결과 |
