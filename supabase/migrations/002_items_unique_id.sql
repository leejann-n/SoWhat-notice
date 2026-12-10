-- 항목 id는 같은 사용자 안에서 공지가 달라도 겹치면 안 된다 (D46).
-- 챗봇의 item_ids와 캘린더 연결(gcal_event_id)이 항목 id만으로 항목을 찾기 때문이다.
-- 001_init.sql을 실행한 뒤 SQL Editor에서 실행한다. 여러 번 실행해도 된다.
-- 이미 겹치는 id가 있으면 실패한다. 아래 조회로 먼저 확인할 수 있다:
--   select user_id, id, count(*) from public.items group by 1, 2 having count(*) > 1;
create unique index if not exists items_user_id_id_key on public.items (user_id, id);
