'use client'

import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { signIn, signUp, verifyEmailCode } from '@/app/auth-actions'
import type { ShopUser } from '@/lib/pos'
import { Brand, Field } from './ui'

export default function ShopAuth({ initialError, onSignIn }: { initialError: string; onSignIn: (user: ShopUser) => void }) {
  const [mode, setMode] = useState<'sign-in' | 'sign-up' | 'verify'>('sign-in')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  const [notice, setNotice] = useState('')
  const signingUp = mode === 'sign-up'
  const verifying = mode === 'verify'

  function changeMode(next: 'sign-in' | 'sign-up') {
    setMode(next)
    setPassword('')
    setCode('')
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (verifying) {
        const result = await verifyEmailCode(username, code)
        if (result.error) setError(result.error)
        else { changeMode('sign-in'); setNotice('ยืนยันอีเมลแล้ว เข้าสู่ระบบด้วยรหัสผ่านที่ตั้งไว้ได้เลย') }
        return
      }
      if (signingUp) {
        const result = await signUp(username, email, password)
        if ('error' in result) setError(result.error)
        else if (result.verificationRequired) { setPassword(''); setMode('verify') }
        else { changeMode('sign-in'); setNotice('สมัครสมาชิกสำเร็จแล้ว กรุณาเข้าสู่ระบบ') }
        return
      }
      const result = await signIn(username, password)
      if ('error' in result) setError(result.error)
      else if ('verificationRequired' in result) { setPassword(''); setMode('verify') }
      else onSignIn(result.user)
    } catch { setError('เชื่อมต่อ Neon Auth ไม่สำเร็จ กรุณาลองอีกครั้ง') }
    finally { setBusy(false) }
  }

  return <main className="login-page"><div className="login-card"><Brand />
    <h1>{verifying ? 'ยืนยันอีเมล' : signingUp ? 'สมัครสมาชิก' : 'เข้าสู่ระบบร้าน'}</h1>
    <form className="form-stack" onSubmit={submit}>
      {verifying ? <>
        <p className="muted">ตรวจสอบอีเมลของบัญชีนี้ แล้วกรอกรหัสยืนยัน หรือเปิดลิงก์ในอีเมลและกลับมาเข้าสู่ระบบ</p>
        <Field label="รหัสยืนยัน 6 หลัก"><input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} disabled={busy} onChange={(event) => setCode(event.target.value)} /></Field>
      </> : <>
        <Field label="ชื่อผู้ใช้"><input name="username" required autoComplete="username" autoCapitalize="none" maxLength={signingUp ? 80 : 256} value={username} disabled={busy} onChange={(event) => setUsername(event.target.value)} /></Field>
        {signingUp && <Field label="อีเมล"><input name="email" required type="email" autoComplete="email" maxLength={256} value={email} disabled={busy} onChange={(event) => setEmail(event.target.value)} /></Field>}
        <Field label={signingUp ? 'รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)' : 'รหัสผ่าน'}><input required type="password" minLength={signingUp ? 8 : undefined} maxLength={128} autoComplete={signingUp ? 'new-password' : 'current-password'} value={password} disabled={busy} onChange={(event) => setPassword(event.target.value)} /></Field>
      </>}
      {notice && <p className="positive" role="status">{notice}</p>}
      {error && <p className="banner-error" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : verifying ? 'ยืนยันอีเมล' : signingUp ? 'สร้างบัญชี' : 'เข้าสู่ระบบ'}<ArrowRight size={19} /></button>
      <button type="button" className="button secondary" disabled={busy} onClick={() => changeMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}>{mode === 'sign-in' ? 'สมัครสมาชิก' : 'กลับไปเข้าสู่ระบบ'}</button>
    </form>
  </div></main>
}
