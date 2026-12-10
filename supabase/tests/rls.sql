-- RLS 확인용. SQL Editor에 통째로 붙여 넣어 실행한다. 끝에서 rollback하므로 데이터가 남지 않는다.
-- 통과하면 마지막에 "RLS OK" 알림이 나오고, 실패하면 어떤 확인이 틀렸는지 오류로 알려 준다.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'rls-a@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'rls-b@example.com');

do $$
declare
  a constant uuid := '00000000-0000-0000-0000-0000000000a1';
  b constant uuid := '00000000-0000-0000-0000-0000000000b2';
  n integer;
begin
  -- 가입 트리거가 profiles를 만들었다
  select count(*) into n from public.profiles where id in (a, b);
  if n <> 2 then raise exception 'profiles 자동 생성 실패: %', n; end if;

  -- A로 로그인한 것처럼 공지와 항목을 넣는다
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.notices (id, user_id, title, source, raw_text, notice_date)
    values ('n-a', a, 'A의 공지', 'text', '원문', '2026-12-09');
  insert into public.items (notice_id, id, user_id, type, text, origin)
    values ('n-a', 'item-1', a, 'todo', '할 일', 'user');

  -- 본인은 1건씩 보인다
  select count(*) into n from public.notices; if n <> 1 then raise exception 'A: notices %', n; end if;
  select count(*) into n from public.items; if n <> 1 then raise exception 'A: items %', n; end if;

  -- 남의 user_id로는 넣을 수 없다
  begin
    insert into public.notices (id, user_id, title, source, raw_text, notice_date)
      values ('n-x', b, 'B 이름으로', 'text', '원문', '2026-12-09');
    raise exception 'A가 B의 공지를 넣을 수 있다';
  exception when insufficient_privilege or others then
    if sqlerrm like 'A가 B의%' then raise; end if;
  end;

  -- 공지의 user_id와 다른 user_id의 항목은 넣을 수 없다 (복합 FK, D43)
  begin
    insert into public.items (notice_id, id, user_id, type, text, origin)
      values ('n-a', 'item-2', b, 'todo', '다른 사람 항목', 'user');
    raise exception '공지와 다른 user_id의 항목이 들어간다';
  exception when others then
    if sqlerrm like '공지와 다른%' then raise; end if;
  end;

  -- B로 바꾸면 A의 행은 0건이고, 고치거나 지울 수도 없다
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.notices; if n <> 0 then raise exception 'B가 A의 공지를 본다: %', n; end if;
  select count(*) into n from public.items; if n <> 0 then raise exception 'B가 A의 항목을 본다: %', n; end if;
  update public.notices set title = '탈취' where id = 'n-a';
  get diagnostics n = row_count; if n <> 0 then raise exception 'B가 A의 공지를 고쳤다'; end if;
  delete from public.notices where id = 'n-a';
  get diagnostics n = row_count; if n <> 0 then raise exception 'B가 A의 공지를 지웠다'; end if;

  -- 로그인하지 않은 요청은 접근할 수 없다
  perform set_config('role', 'anon', true);
  begin
    perform 1 from public.notices;
    raise exception 'anon이 notices를 읽을 수 있다';
  exception when insufficient_privilege then null;
  end;

  -- 공지를 지우면 항목도 함께 지워진다 (A, 연쇄 삭제)
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  delete from public.notices where id = 'n-a';
  select count(*) into n from public.items; if n <> 0 then raise exception '항목이 연쇄 삭제되지 않았다'; end if;

  raise notice 'RLS OK';
end $$;

rollback;
