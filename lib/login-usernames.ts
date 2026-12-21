import 'server-only'
import { getSql } from './neon'

export async function resolveUsername(username: string): Promise<string | null> {
  const query = getSql()
  const matches = await query`
    with assigned as (
      select owner_id from tao_pos.login_usernames
      where username = lower(normalize(${username}::text, NFC)) and owner_id is not null
    )
    select u.email from neon_auth."user" u
    where u.id::text = (select owner_id from assigned)
      or (not exists (select 1 from assigned)
          and lower(normalize(btrim(u.name), NFC)) = lower(normalize(${username}::text, NFC)))
    limit 2
  `
  return matches.length === 1 ? matches[0].email as string : null
}

export async function reserveUsername(username: string, reservationId: string): Promise<boolean> {
  const query = getSql()
  const rows = await query`
    with requested(username) as (values (lower(normalize(${username}::text, NFC))))
    insert into tao_pos.login_usernames as accounts (username, reservation_id, reserved_until)
    select requested.username, ${reservationId}::uuid, now() + interval '5 minutes' from requested
    where not exists (
      select 1 from neon_auth."user" u where lower(normalize(btrim(u.name), NFC)) = requested.username
    )
    on conflict (username) do update
    set reservation_id = excluded.reservation_id, reserved_until = excluded.reserved_until
    where accounts.owner_id is null and accounts.reserved_until <= now()
    returning username
  `
  return rows.length === 1
}

export async function assignUsername(username: string, reservationId: string, ownerId: string): Promise<void> {
  const query = getSql()
  await query`
    update tao_pos.login_usernames
    set owner_id = ${ownerId}, reservation_id = null, reserved_until = null
    where username = lower(normalize(${username}::text, NFC)) and reservation_id = ${reservationId}::uuid
      and exists (
        select 1 from neon_auth."user" u where u.id::text = ${ownerId}
          and lower(normalize(btrim(u.name), NFC)) = tao_pos.login_usernames.username
      )
  `
}

export async function releaseUsername(username: string, reservationId: string): Promise<void> {
  const query = getSql()
  await query`
    delete from tao_pos.login_usernames
    where username = lower(normalize(${username}::text, NFC)) and reservation_id = ${reservationId}::uuid
  `
}
