-- 읽기 전용 공유 링크의 만료 시각 (FR-32, D51)
-- 003까지 실행한 뒤 SQL Editor에서 파일 내용을 붙여 넣어 실행한다. 여러 번 실행해도 된다.
alter table public.notices add column if not exists share_expires_at timestamptz;
