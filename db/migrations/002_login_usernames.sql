begin;

create table if not exists tao_pos.login_usernames (
  username text primary key check (char_length(username) between 1 and 80),
  owner_id text unique,
  reservation_id uuid,
  reserved_until timestamptz,
  check (
    (owner_id is null and reservation_id is not null and reserved_until is not null)
    or (owner_id is not null and reservation_id is null and reserved_until is null)
  )
);

alter table tao_pos.login_usernames enable row level security;
revoke all on tao_pos.login_usernames from public;

commit;
