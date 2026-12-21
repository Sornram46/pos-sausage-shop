'use server'

import { randomUUID } from 'node:crypto'
import { assignUsername, releaseUsername, reserveUsername, resolveUsername } from '@/lib/login-usernames'
import { getAuth, getRegistrationAuth } from '@/lib/neon'
import type { ShopUser } from '@/lib/pos'

type AuthResult = { user: ShopUser } | { verificationRequired: true } | { error: string }
type SignupResult = { verificationRequired: boolean } | { error: string }

const invalidLogin = 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบชื่อผู้ใช้และรหัสผ่าน'
const authUnavailable = 'เชื่อมต่อระบบบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง'

function validEmail(email: unknown): boolean {
  return typeof email === 'string' && email.length <= 256 && /^[^\s@]+@[^\s@]+$/.test(email.trim())
}

async function getLoginEmail(identifier: unknown): Promise<string | null> {
  if (typeof identifier !== 'string' || !identifier.trim() || identifier.length > 256) return null
  if (validEmail(identifier)) return identifier.trim()
  const username = identifier.trim().normalize('NFC')
  return username.length <= 80 ? resolveUsername(username) : null
}

export async function signIn(username: string, password: string): Promise<AuthResult> {
  if (typeof password !== 'string' || !password || password.length > 128) return { error: invalidLogin }
  try {
    const email = await getLoginEmail(username)
    if (!email) return { error: invalidLogin }
    const { data, error } = await getAuth().signIn.email({ email, password })
    if (error?.code === 'email_not_verified' || error?.code === 'email_not_confirmed') return { verificationRequired: true }
    if (error && error.status >= 500) return { error: authUnavailable }
    if (error || !data?.user) return { error: invalidLogin }
    return { user: { id: data.user.id, email: data.user.email } }
  } catch {
    return { error: authUnavailable }
  }
}

export async function signUp(name: string, email: string, password: string): Promise<SignupResult> {
  const username = typeof name === 'string' ? name.trim().normalize('NFC') : ''
  if (!username || username.length > 80 || /[@\p{Cc}]/u.test(username)) {
    return { error: 'กรุณาระบุชื่อผู้ใช้ไม่เกิน 80 ตัวอักษร และไม่ใส่เครื่องหมาย @' }
  }
  if (!validEmail(email) || typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return { error: 'กรุณากรอกอีเมลและรหัสผ่าน 8–128 ตัวอักษร' }
  }

  const reservationId = randomUUID()
  let reserved = false
  let created = false
  let registration: Awaited<ReturnType<typeof getRegistrationAuth>> | undefined
  try {
    registration = await getRegistrationAuth()
    reserved = await reserveUsername(username, reservationId)
    if (!reserved) return { error: 'ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น' }
    const { data, error } = await registration.client.signUp.email({ name: username, email: email.trim(), password, callbackURL: registration.callbackURL })
    if (error && error.status >= 500) return { error: authUnavailable }
    if (error || !data?.user) return { error: 'สมัครสมาชิกไม่สำเร็จ กรุณาตรวจสอบข้อมูล หากมีบัญชีอยู่แล้วให้เข้าสู่ระบบ' }
    created = true
    // Neon already saved the username on the account. The legacy lookup still works if this write fails.
    await assignUsername(username, reservationId, data.user.id).catch(() => {
      console.warn('[POS] Could not finish assigning a reserved username')
    })
    return { verificationRequired: !data.token && !data.user.emailVerified }
  } catch {
    return { error: authUnavailable }
  } finally {
    if (reserved && !created) await releaseUsername(username, reservationId).catch(() => undefined)
    await registration?.endSession()
  }
}

export async function verifyEmailCode(username: string, code: string): Promise<{ error?: string }> {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) return { error: 'กรุณากรอกรหัสยืนยัน 6 หลัก' }
  const invalidCode = 'ยืนยันอีเมลไม่สำเร็จ กรุณาตรวจสอบรหัสยืนยัน'
  let registration: Awaited<ReturnType<typeof getRegistrationAuth>> | undefined
  try {
    const email = await getLoginEmail(username)
    if (!email) return { error: invalidCode }
    registration = await getRegistrationAuth()
    const { error } = await registration.client.emailOtp.verifyEmail({ email, otp: code.trim() })
    return error ? { error: invalidCode } : {}
  } catch {
    return { error: authUnavailable }
  } finally {
    await registration?.endSession()
  }
}

export async function signOut(): Promise<{ error?: string }> {
  try {
    const { error } = await getAuth().signOut()
    return error ? { error: 'ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง' } : {}
  } catch {
    return { error: 'ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง' }
  }
}
