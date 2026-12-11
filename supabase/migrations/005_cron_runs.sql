-- 크론 실행 기록 (FR-30). 004까지 실행한 뒤 SQL Editor에서 실행한다. 여러 번 실행해도 된다.
-- Vercel Hobby는 로그를 1시간만 보관하므로, 크론이 돌았는지·몇 명을 처리했는지를 여기에 남긴다.
-- 토큰·비밀 값·사용자 id·오류 메시지는 담지 않는다(상태 번호 같은 짧은 코드만).
create table if not exists public.cron_runs (
  id bigint generated always as identity primary key,
  job text not null default 'calendar',
  started_at timestamptz not null,
  finished_at timestamptz,
  -- running: 끝나지 않음(시간 초과로 끊겼을 수 있다)
  outcome text not null default 'running',
  http_status integer,
  users_total integer not null default 0,
  ok integer not null default 0,
  error integer not null default 0,
  reconnect integer not null default 0,
  left_over integer not null default 0,
  error_codes jsonb not null default '{}'::jsonb
);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cron_runs_outcome_check') then
    alter table public.cron_runs
      add constraint cron_runs_outcome_check check (
        outcome in ('running', 'ok', 'partial', 'list_failed', 'not_configured', 'unauthorized', 'no_secret_configured')
      );
  end if;
end $$;

create index if not exists cron_runs_started_at_idx on public.cron_runs (started_at desc);

-- 서비스 키(서버)만 읽고 쓴다. 정책이 없으므로 로그인한 사용자·익명은 접근할 수 없다.
alter table public.cron_runs enable row level security;
