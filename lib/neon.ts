import 'server-only'
import { createNeonAuth } from '@neon/auth/next/server'
import { createAuthServer, NEON_AUTH_SESSION_COOKIE_NAME } from '@neon/auth/server'
import { neon, type NeonQueryFunction } from '@neondatabase/serverless'
import { cookies, headers } from 'next/headers'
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

export async function getRegistrationAuth() {
  if (!authUrl || !cookieSecret || databaseMode !== 'neon') throw new Error('การตั้งค่า Neon ยังไม่ครบ')
  const requestHeaders = await headers()
  const origin = requestHeaders.get('origin') || requestHeaders.get('referer')?.split('/').slice(0, 3).join('/') || ''
  // Keep any signup or verification session on the server until it is revoked.
  const registrationCookies = new Map<string, string>()
  const client = createAuthServer({
    baseUrl: authUrl,
    cookieSecret,
    context: () => ({
      getCookies: () => [...registrationCookies].map(([name, value]) => `${name}=${value}`).join('; '),
      setCookie: (name, value) => { registrationCookies.set(name, value) },
      getHeader: (name) => requestHeaders.get(name),
      getOrigin: () => origin,
      getFramework: () => 'nextjs',
    }),
  })
  return {
    client,
    callbackURL: origin ? new URL('/', origin).href : undefined,
    async endSession() {
      if (registrationCookies.get(NEON_AUTH_SESSION_COOKIE_NAME)) await client.signOut().catch(() => undefined)
    },
  }
}

export async function getShopUser(): Promise<ShopUser | null> {
  if (!(await cookies()).has(NEON_AUTH_SESSION_COOKIE_NAME)) return null
  const { data, error } = await getAuth().getSession()
  if (error) throw new Error('ตรวจสอบการเข้าสู่ระบบกับ Neon ไม่สำเร็จ')
  return data?.user ? { id: data.user.id, email: data.user.email } : null
}

export function getSql() {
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
  if (command.type === 'item') {
    await query`select tao_pos.save_stock_item(${owner}::text, ${JSON.stringify(command.item)}::jsonb)`
    return
  }
  await query`select tao_pos.apply(${owner}::text, ${JSON.stringify(command)}::jsonb)`
}
