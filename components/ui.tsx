'use client'

import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { Flame, X } from 'lucide-react'

export function Brand({ name = 'เตาถ่าน' }: { name?: string }) {
  return <div className="brand">
    <span className="brand-icon"><Flame size={24} strokeWidth={2.15} /></span>
    <span className="brand-text"><strong>{name}</strong><small>ระบบขายหน้าร้าน</small></span>
  </div>
}

export const ErrorContext = createContext({ error: '', clear: () => {} })

export function Modal({ title, children, onClose, busy = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { error, clear } = useContext(ErrorContext)
  function close() { clear(); onClose() }
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  return <dialog ref={dialog} className="dialog" aria-labelledby="dialog-title" onCancel={(event) => { event.preventDefault(); if (!busy) close() }} onClick={(event) => { if (event.target === event.currentTarget && !busy) close() }}>
    <section className="dialog-inner">
      <div className="dialog-title"><h2 id="dialog-title">{title}</h2><button type="button" className="icon-button" aria-label="ปิด" onClick={close} disabled={busy}><X size={21} /></button></div>
      {error && <p className="banner-error" role="alert">{error}</p>}
      {children}
    </section>
  </dialog>
}

export function Heading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}
