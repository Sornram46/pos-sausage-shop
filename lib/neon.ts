import 'server-only'
import { createNeonAuth } from '@neon/auth/next/server'
import { NEON_AUTH_SESSION_COOKIE_NAME } from '@neon/auth/server'
import { neon, type NeonQueryFunction } from '@neondatabase/serverless'
import { cookies } from 'next/headers'
import type { Command, ShopUser, Store } from './pos'

const databaseUrl = process.env.DATABASE_URL?.trim()
const authUrl = process.env.NEON_AUTH_BASE_URL?.trim()
const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET?.trim()

export const databaseMode = [databaseUrl, authUrl, cookieSecret].every((value) => !value)
  ? 'demo'
  : databaseUrl && authUrl && cookieSecret && cookieSecret.length >= 32 ? 'neon' : 'incomplete'

let auth: ReturnType<typeof createNeonAuth> | undefined
let sql: NeonQueryFunction<false, false> | undefined

export function getAuth() {
  if (!authUrl || !cookieSecret || databaseMode !== 'neon') throw new Error('การตั้งค่า Neon ยังไม่ครบ')
  auth ??= createNeonAuth({ baseUrl: authUrl, cookies: { secret: cookieSecret, sessionDataTtl: 60 } })
  return auth
}

export async function getShopUser(): Promise<ShopUser | null> {
  if (!(await cookies()).has(NEON_AUTH_SESSION_COOKIE_NAME)) return null
  const { data, error } = await getAuth().getSession()
  if (error) throw new Error('ตรวจสอบการเข้าสู่ระบบกับ Neon ไม่สำเร็จ')
  return data?.user ? { id: data.user.id, email: data.user.email } : null
}

function getSql() {
  if (!databaseUrl || databaseMode !== 'neon') throw new Error('การตั้งค่า Neon ยังไม่ครบ')
  sql ??= neon(databaseUrl)
  return sql
}

export async function snapshot(owner: string, day: string): Promise<Store> {
  const query = getSql()
  const [row] = await query`select tao_pos.snapshot(${owner}::text, ${day}::date) as store`
  return row.store as Store
}

export async function applyCommand(owner: string, command: Command) {
  const query = getSql()
  await query`select tao_pos.apply(${owner}::text, ${JSON.stringify(command)}::jsonb)`
}
