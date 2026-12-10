-- 구글 캘린더 동기화 상태 (FR-30, D50)
-- 002까지 실행한 뒤 SQL Editor에서 실행한다. 여러 번 실행해도 된다.
alter table public.calendar_links add column if not exists sync_state text not null default 'idle';
alter table public.calendar_links add column if not exists last_synced_at timestamptz;
alter table public.calendar_links add column if not exists last_synced_count integer not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'calendar_links_sync_state_check') then
    alter table public.calendar_links
      add constraint calendar_links_sync_state_check check (sync_state in ('idle', 'ok', 'error', 'reconnect'));
  end if;
end $$;
