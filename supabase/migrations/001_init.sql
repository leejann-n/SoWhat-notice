-- 그래서 뭐 해? 초기 스키마 (FR-25·26). Supabase SQL Editor에 통째로 붙여 넣어 실행한다.
-- 여러 번 실행해도 오류가 나지 않는다.

-- ───────── 테이블 ─────────

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text,
  created_at timestamptz not null default now()
);

create table if not exists public.notices (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  source text not null check (source in ('text', 'image', 'pdf', 'docx')),
  raw_text text not null,
  notice_date date not null,
  share_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- items가 "공지의 user_id와 같은 user_id"만 갖도록 묶는 데 쓴다 (D43)
  unique (id, user_id)
);
create index if not exists notices_user_created_idx on public.notices (user_id, created_at desc);

create table if not exists public.items (
  notice_id text not null,
  id text not null,
  user_id uuid not null,
  position integer not null default 0,
  type text not null check (type in ('deadline', 'todo', 'risk', 'dont')),
  text text not null,
  detail text,
  due_date date,
  due_time time,
  due_raw text,
  evidence jsonb,
  needs_review boolean not null default false,
  review_reasons jsonb not null default '[]'::jsonb,
  origin text not null check (origin in ('ai', 'user')),
  done boolean not null default false,
  gcal_event_id text,
  memo jsonb not null default '{"links": [], "facts": []}'::jsonb,
  -- 항목 id는 공지 안에서만 유일하다 (예: 모든 공지에 item-1이 있을 수 있다)
  primary key (notice_id, id),
  -- 공지 삭제·탈퇴 시 함께 삭제되고, 공지와 다른 user_id는 넣을 수 없다 (D43)
  foreign key (notice_id, user_id) references public.notices (id, user_id) on delete cascade
);
create index if not exists items_user_idx on public.items (user_id);

create table if not exists public.calendar_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  google_refresh_token text, -- 앱에서 암호화한 값만 저장한다
  google_calendar_id text,
  ics_token text not null unique check (char_length(ics_token) = 32),
  reminders jsonb not null default '[]'::jsonb
);

-- ───────── 가입 시 profiles 자동 생성 ─────────

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────── RLS: 본인 행만 ─────────
-- 새 테이블 자동 RLS 설정과 상관없이 명시한다.

alter table public.profiles enable row level security;
alter table public.notices enable row level security;
alter table public.items enable row level security;
alter table public.calendar_links enable row level security;

-- 로그인하지 않은 요청(anon)은 테이블에 접근하지 못한다.
revoke all on public.profiles, public.notices, public.items, public.calendar_links from anon;

-- profiles (본인 = id)
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_insert_own on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_delete_own on public.profiles for delete to authenticated
  using (id = (select auth.uid()));

-- notices (본인 = user_id)
drop policy if exists notices_select_own on public.notices;
drop policy if exists notices_insert_own on public.notices;
drop policy if exists notices_update_own on public.notices;
drop policy if exists notices_delete_own on public.notices;
create policy notices_select_own on public.notices for select to authenticated
  using (user_id = (select auth.uid()));
create policy notices_insert_own on public.notices for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy notices_update_own on public.notices for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notices_delete_own on public.notices for delete to authenticated
  using (user_id = (select auth.uid()));

-- items (본인 = user_id)
drop policy if exists items_select_own on public.items;
drop policy if exists items_insert_own on public.items;
drop policy if exists items_update_own on public.items;
drop policy if exists items_delete_own on public.items;
create policy items_select_own on public.items for select to authenticated
  using (user_id = (select auth.uid()));
create policy items_insert_own on public.items for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy items_update_own on public.items for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy items_delete_own on public.items for delete to authenticated
  using (user_id = (select auth.uid()));

-- calendar_links (본인 = user_id)
drop policy if exists calendar_links_select_own on public.calendar_links;
drop policy if exists calendar_links_insert_own on public.calendar_links;
drop policy if exists calendar_links_update_own on public.calendar_links;
drop policy if exists calendar_links_delete_own on public.calendar_links;
create policy calendar_links_select_own on public.calendar_links for select to authenticated
  using (user_id = (select auth.uid()));
create policy calendar_links_insert_own on public.calendar_links for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy calendar_links_update_own on public.calendar_links for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy calendar_links_delete_own on public.calendar_links for delete to authenticated
  using (user_id = (select auth.uid()));
