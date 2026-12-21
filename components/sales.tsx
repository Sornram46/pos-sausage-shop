'use client'

import { ArrowDown, ArrowRight, Banknote, Check, ChevronRight, CircleCheck, CreditCard, Flame, Grid2X2, List, Minus, Plus, ScanLine, ShoppingBag, SlidersHorizontal, Trash2 } from 'lucide-react'
import Image from 'next/image'
import { useRef, useState, type FormEvent } from 'react'
import { baht, moneyNumber, paymentText, priceCart, satang, type CartLine, type Command, type OrderLine, type Payment, type Settings } from '@/lib/pos'
import { Field, Heading, Modal } from './ui'

type Props = { settings: Settings; cart: CartLine[]; setCart: (cart: CartLine[]) => void; commit: (command: Command) => Promise<boolean>; busy: boolean; navigate: (view: 'orders') => void }

export function Sales({ settings, cart, setCart, commit, busy, navigate }: Props) {
  const [filter, setFilter] = useState<'all' | 'presets' | 'custom'>('all')
  const [modal, setModal] = useState<'custom' | 'payment' | 'complete' | null>(null)
  const [customMode, setCustomMode] = useState<'amount' | 'pieces'>('amount')
  const [custom, setCustom] = useState('')
  const [customError, setCustomError] = useState('')
  const [method, setMethod] = useState<Payment>('cash')
  const [cash, setCash] = useState('')
  const [note, setNote] = useState('')
  const [receipt, setReceipt] = useState({ total: 0, change: 0 })
  const attempt = useRef<{ id: string; key: string } | null>(null)
  const orderPanel = useRef<HTMLElement>(null)

  let lines: OrderLine[] = []
  let cartError = ''
  try { lines = priceCart(cart, settings) } catch (error) { cartError = (error as Error).message }
  const total = lines.reduce((sum, line) => sum + line.amount * line.count, 0)
  const items = lines.reduce((sum, line) => sum + line.count, 0)
  const pieces = lines.reduce((sum, line) => sum + line.pieces * line.count, 0)
  const received = method === 'cash' ? satang(cash) : total
  const change = Math.max(0, received - total)
  const customAmount = customMode === 'amount' ? satang(custom) : Number(custom) * settings.unitPrice
  const customPieces = customAmount / settings.unitPrice

  function add(line: CartLine) {
    const existing = cart.findIndex((row) => row.preset === line.preset && (line.preset || row.pieces === line.pieces))
    if (existing === -1) setCart([...cart, line])
    else setCart(cart.map((row, index) => index === existing ? { ...row, count: Math.min(999, row.count + 1) } : row))
  }

  function step(index: number, delta: number) {
    setCart(cart.map((line, i) => i === index ? { ...line, count: Math.min(999, line.count + delta) } : line).filter((line) => line.count > 0))
  }

  function addCustom(event: FormEvent) {
    event.preventDefault()
    if (!Number.isInteger(customPieces) || customPieces < 1 || customPieces > 100000) {
      setCustomError(customMode === 'amount' ? `ยอดต้องหารด้วย ${baht(settings.unitPrice)} ลงตัว` : 'กรอกจำนวนเต็มตั้งแต่ 1 ถึง 100,000 ลูก')
      return
    }
    if (customAmount < settings.minimum) { setCustomError(`ยอดสั่งขั้นต่ำ ${baht(settings.minimum)}`); return }
    add({ preset: null, pieces: customPieces, count: 1 })
    setModal(null)
  }

  async function checkout(event: FormEvent) {
    event.preventDefault()
    if (busy || !total || received < total || received > 1000000000000) return
    const details = { lines: cart, total, paid: received, payment: method, note: note.trim() }
    const key = JSON.stringify(details)
    if (attempt.current?.key !== key) attempt.current = { id: crypto.randomUUID(), key }
    if (await commit({ type: 'checkout', ...details, id: attempt.current.id })) {
      attempt.current = null
      setReceipt({ total, change })
      setCart([])
      setNote('')
      setModal('complete')
    }
  }

  return <div className="sales-layout">
    <section className="sales-main">
      <Heading title="ขายหน้าร้าน" description="เลือกชุดไส้กรอกแล้วรับชำระเงิน" />

      <div className="food-banner">
        <Image src="/sausage-hero.webp" fill alt="" sizes="(max-width: 900px) 100vw, 58vw" preload unoptimized />
        <div className="banner-overlay" />
        <div className="banner-content">
          <div className="banner-tag"><Flame size={15} /> ย่างเตาถ่าน</div>
          <h2>{settings.product}</h2>
          <div className="banner-price"><strong>{baht(settings.unitPrice)}</strong><span>/ ลูก</span></div>
        </div>
      </div>

      <div className="menu-heading">
        <div><h2>เลือกชุดไส้กรอก</h2><p>แตะชุดเพื่อเพิ่มในออเดอร์</p></div>
        <div className="filters" aria-label="ตัวกรองชุดสินค้า">
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')} aria-pressed={filter === 'all'}><Grid2X2 size={14} /> ทั้งหมด</button>
          <button className={filter === 'presets' ? 'active' : ''} onClick={() => setFilter('presets')} aria-pressed={filter === 'presets'}>ชุดพร้อมขาย</button>
          <button className={filter === 'custom' ? 'active' : ''} onClick={() => setFilter('custom')} aria-pressed={filter === 'custom'}>กำหนดเอง</button>
        </div>
      </div>

      <div className="product-grid">
        {filter !== 'custom' && settings.presets.map((preset, index) => <button key={preset.id} type="button" className={`product-card ${index === 0 ? 'featured' : ''}`} onClick={() => add({ preset: preset.id, pieces: preset.pieces, count: 1 })} aria-label={`เพิ่ม ${preset.name} ${baht(preset.amount)} ${preset.pieces} ลูก`}>
          <span className="product-label">{preset.name}</span>
          <strong>{baht(preset.amount)}</strong>
          <span className="product-tail"><span>{preset.pieces.toLocaleString('en-US')} ลูก</span><span className="add-icon"><Plus size={19} /></span></span>
        </button>)}
        {filter !== 'presets' && <button type="button" className="product-card custom-card" onClick={() => { setCustom(''); setCustomMode('amount'); setCustomError(''); setModal('custom') }}>
          <span className="custom-icon"><SlidersHorizontal size={22} /></span>
          <strong>กำหนดเอง</strong>
          <span className="product-tail"><span>ระบุราคา / จำนวน</span><span className="add-icon"><Plus size={19} /></span></span>
        </button>}
        {filter === 'presets' && !settings.presets.length && <p className="muted">ยังไม่มีชุดพร้อมขาย เพิ่มชุดได้ในตั้งค่าร้าน</p>}
      </div>
    </section>

    <aside className="order-panel" ref={orderPanel} aria-label="ออเดอร์ปัจจุบัน">
      <div className="order-heading"><span className="order-icon"><ShoppingBag size={22} /></span><div><h2>ออเดอร์ปัจจุบัน</h2><p aria-live="polite">{items} รายการ</p></div>{cart.length > 0 && <button className="icon-button clear-cart" onClick={() => { setCart([]); setNote('') }} aria-label="ล้างออเดอร์"><Trash2 size={19} /></button>}</div>
      {cartError && <p className="banner-error cart-error">{cartError} กรุณาล้างออเดอร์แล้วเลือกชุดอีกครั้ง</p>}
      <div className="order-body">
        {!cart.length ? <div className="order-empty"><span className="empty-icon"><ShoppingBag size={36} strokeWidth={1.45} /></span><strong>ยังไม่มีรายการ</strong><p>เลือกชุดไส้กรอกเพื่อเริ่มออเดอร์</p></div> : <div className="cart-lines">
          {lines.map((line, index) => <div className="cart-line" key={`${line.preset ?? 'custom'}-${line.pieces}`}>
            <div className="cart-line-title"><div><strong>{line.name}</strong><p>{line.pieces} ลูก · {baht(line.amount)}</p></div><b>{baht(line.amount * line.count)}</b></div>
            <div className="stepper"><button onClick={() => step(index, -1)} aria-label={`ลด ${line.name}`}><Minus size={15} /></button><span>{line.count}</span><button onClick={() => step(index, 1)} aria-label={`เพิ่มจำนวน ${line.name}`}><Plus size={15} /></button></div>
          </div>)}
        </div>}
      </div>
      <div className="order-footer">
        <div className="summary-row"><span>จำนวนทั้งหมด</span><span>{pieces.toLocaleString('en-US')} ลูก</span></div>
        <div className="total-row"><span>ยอดรวม</span><strong>{baht(total)}</strong></div>
        <button className="button primary checkout" type="button" disabled={!total || busy || Boolean(cartError)} onClick={() => { setMethod(settings.cash ? 'cash' : 'transfer'); setCash(moneyNumber(total).replaceAll(',', '')); setModal('payment') }}><CreditCard size={20} /> รับชำระเงิน <ArrowRight size={18} className="end-icon" /></button>
        <button type="button" className="history-link" onClick={() => navigate('orders')}><List size={16} /> ดูประวัติออเดอร์ <ChevronRight size={15} /></button>
      </div>
    </aside>

    {items > 0 && <button type="button" className="mobile-cart button primary" onClick={() => orderPanel.current?.scrollIntoView({ block: 'start' })}><ShoppingBag size={19} /> {items} รายการ <span>{baht(total)}</span><ArrowDown size={17} /></button>}

    {modal === 'custom' && <Modal title="เพิ่มชุดกำหนดเอง" onClose={() => setModal(null)}>
      <form className="form-stack" onSubmit={addCustom}>
        <div className="tabs"><button type="button" className={customMode === 'amount' ? 'active' : ''} aria-pressed={customMode === 'amount'} onClick={() => { setCustomMode('amount'); setCustom(''); setCustomError('') }}>ระบุราคา</button><button type="button" className={customMode === 'pieces' ? 'active' : ''} aria-pressed={customMode === 'pieces'} onClick={() => { setCustomMode('pieces'); setCustom(''); setCustomError('') }}>ระบุจำนวน</button></div>
        <Field label={customMode === 'amount' ? 'ราคา (บาท)' : 'จำนวน (ลูก)'}><input autoFocus required type="number" min={customMode === 'amount' ? 0.01 : 1} step={customMode === 'amount' ? 0.01 : 1} value={custom} onChange={(event) => { setCustom(event.target.value); setCustomError('') }} /></Field>
        <div className="form-summary"><span>{Number.isInteger(customPieces) ? `${customPieces.toLocaleString('en-US')} ลูก` : 'จำนวนต้องเป็นเลขเต็มลูก'}</span><strong>{baht(customAmount)}</strong></div>
        {customError && <p role="alert" className="inline-error">{customError}</p>}
        <button type="submit" className="button primary"><Plus size={19} /> เพิ่มในออเดอร์</button>
      </form>
    </Modal>}

    {modal === 'payment' && <Modal title="รับชำระเงิน" busy={busy} onClose={() => setModal(null)}>
      <form className="form-stack" onSubmit={checkout}>
        <div className="form-summary"><span>ยอดที่ต้องชำระ</span><strong>{baht(total)}</strong></div>
        <div className="tabs" aria-label="ช่องทางชำระเงิน">
          {settings.cash && <button type="button" className={method === 'cash' ? 'active' : ''} aria-pressed={method === 'cash'} onClick={() => setMethod('cash')}><Banknote size={19} /> {paymentText.cash}</button>}
          {settings.transfer && <button type="button" className={method === 'transfer' ? 'active' : ''} aria-pressed={method === 'transfer'} onClick={() => setMethod('transfer')}><ScanLine size={19} /> {paymentText.transfer}</button>}
        </div>
        {method === 'cash' ? <>
          <Field label="เงินที่รับ (บาท)"><input required type="number" min={total / 100} max="10000000000" step="0.01" value={cash} onChange={(event) => setCash(event.target.value)} disabled={busy} /></Field>
          <div className="cash-options"><button type="button" onClick={() => setCash(String(total / 100))}>พอดี</button>{[20, 50, 100, 500, 1000].filter((value) => value * 100 > total).slice(0, 3).map((value) => <button key={value} type="button" onClick={() => setCash(String(value))}>฿{value.toLocaleString('en-US')}</button>)}</div>
          <div className="summary-row"><span>เงินทอน</span><strong>{baht(change)}</strong></div>
        </> : <p className="muted">ตรวจสอบยอดโอนเข้าบัญชีก่อนกดยืนยัน</p>}
        <Field label="หมายเหตุ (ถ้ามี)"><input value={note} maxLength={240} onChange={(event) => setNote(event.target.value)} disabled={busy} /></Field>
        <button type="submit" className="button primary" disabled={busy || received < total}><Check size={19} /> {busy ? 'กำลังบันทึก…' : 'ยืนยันการชำระเงิน'}</button>
      </form>
    </Modal>}

    {modal === 'complete' && <Modal title="บันทึกออเดอร์แล้ว" onClose={() => setModal(null)}>
      <div className="form-stack"><div className="success-amount"><CircleCheck size={39} /><strong>{baht(receipt.total)}</strong></div>
        {receipt.change > 0 && <div className="form-summary"><span>เงินทอน</span><strong>{baht(receipt.change)}</strong></div>}
        <button className="button primary" onClick={() => setModal(null)}>เริ่มออเดอร์ใหม่ <ArrowRight size={19} /></button>
      </div>
    </Modal>}
  </div>
}
