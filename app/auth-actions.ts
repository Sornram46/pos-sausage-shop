'use server'

import { getAuth } from '@/lib/neon'
import type { ShopUser } from '@/lib/pos'
import { headers } from 'next/headers'

type AuthResult = { user: ShopUser } | { verificationRequired: true } | { error: string }

function validEmail(email: unknown): email is string {
  return typeof email === 'string' && email.length <= 256 && /^[^\s@]+@[^\s@]+$/.test(email.trim())
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  if (!validEmail(email) || typeof password !== 'string' || !password || password.length > 128) {
    return { error: 'กรุณาตรวจสอบอีเมลและรหัสผ่าน' }
  }
  try {
    const { data, error } = await getAuth().signIn.email({ email: email.trim(), password })
    if (error?.code === 'email_not_verified' || error?.code === 'email_not_confirmed') return { verificationRequired: true }
    if (error && error.status >= 500) return { error: 'เชื่อมต่อ Neon Auth ไม่สำเร็จ กรุณาลองอีกครั้ง' }
    if (error || !data?.user) return { error: 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบอีเมลและรหัสผ่าน' }
    return { user: { id: data.user.id, email: data.user.email } }
  } catch {
    return { error: 'เชื่อมต่อ Neon Auth ไม่สำเร็จ กรุณาลองอีกครั้ง' }
  }
}

export async function signUp(name: string, email: string, password: string): Promise<AuthResult> {
  if (typeof name !== 'string' || !name.trim() || name.length > 80 || !validEmail(email) || typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return { error: 'กรุณากรอกชื่อ อีเมล และรหัสผ่าน 8–128 ตัวอักษร' }
  }
  try {
    const origin = (await headers()).get('origin')
    const callbackURL = origin ? new URL('/', origin).href : undefined
    const { data, error } = await getAuth().signUp.email({ name: name.trim(), email: email.trim(), password, callbackURL })
    if (error && error.status >= 500) return { error: 'เชื่อมต่อ Neon Auth ไม่สำเร็จ กรุณาลองอีกครั้ง' }
    if (error || !data?.user) return { error: 'สมัครสมาชิกไม่สำเร็จ กรุณาตรวจสอบข้อมูล หากมีบัญชีอยู่แล้วให้เข้าสู่ระบบ' }
    if (!data.token) return { verificationRequired: true }
    return { user: { id: data.user.id, email: data.user.email } }
  } catch {
    return { error: 'เชื่อมต่อ Neon Auth ไม่สำเร็จ กรุณาลองอีกครั้ง' }
  }
}

export async function verifyEmailCode(email: string, code: string): Promise<{ error?: string }> {
  if (!validEmail(email) || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) return { error: 'กรุณากรอกรหัสยืนยัน 6 หลัก' }
  try {
    const { error } = await getAuth().emailOtp.verifyEmail({ email: email.trim(), otp: code.trim() })
    return error ? { error: 'ยืนยันอีเมลไม่สำเร็จ กรุณาตรวจสอบรหัสยืนยัน' } : {}
  } catch {
    return { error: 'เชื่อมต่อ Neon Auth ไม่สำเร็จ กรุณาลองอีกครั้ง' }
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
