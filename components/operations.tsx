'use client'

import { ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, CalendarDays, CircleAlert, Coins, Package, Pencil, Plus, ReceiptText, Search, Trash2, Wallet } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { baht, orderNumber, paymentText, quantity, roundStock, satang, thaiDate, thaiTime, today, type Command, type Entry, type Order, type Stock, type StockItemInput, type Store } from '@/lib/pos'
import { Field, Heading, Modal } from './ui'

type Base = { store: Store; day: string; setDay: (day: string) => void; busy: boolean; commit: (command: Command) => Promise<boolean> }

function DateInput({ day, setDay }: Pick<Base, 'day' | 'setDay'>) {
  return <label className="date-input"><CalendarDays size={18} /><input type="date" aria-label="เลือกวันที่" max={today()} value={day} onChange={(event) => { if (event.target.value && event.target.value <= today()) setDay(event.target.value) }} /></label>
}

export function Orders({ store, day, setDay, busy, commit }: Base) {
  const [selected, setSelected] = useState<string | null>(null)
  const [voiding, setVoiding] = useState(false)
  const [reason, setReason] = useState('')
  const [search, setSearch] = useState('')
  const orders = store.orders.filter((order) => today(new Date(order.created_at)) === day)
  const visible = orders.filter((order) => `${orderNumber(order)} ${order.note}`.toLowerCase().includes(search.trim().toLowerCase()))
  const order = orders.find((row) => row.id === selected)

  function open(row: Order) { setSelected(row.id); setVoiding(false); setReason('') }

  return <section className="workspace">
    <Heading title="ประวัติออเดอร์" description="ตรวจสอบรายการขายและการชำระเงิน" action={<DateInput day={day} setDay={setDay} />} />
    <div className="surface">
      <div className="section-toolbar"><div><h2>รายการออเดอร์</h2><p>{thaiDate(day)} · {orders.length} ออเดอร์</p></div><label className="search-box"><Search size={17} /><input aria-label="ค้นหาเลขออเดอร์หรือหมายเหตุ" placeholder="ค้นหาเลขออเดอร์" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
      {visible.length ? <div className="table-scroll"><table><thead><tr><th>ออเดอร์</th><th>เวลา</th><th>ช่องทางชำระ</th><th>สถานะ</th><th className="number-cell">ยอดรวม</th><th><span className="sr-only">รายละเอียด</span></th></tr></thead><tbody>{visible.map((row) => <tr key={row.id}>
        <td><strong>{orderNumber(row)}</strong></td><td>{thaiTime(row.created_at)} น.</td><td>{paymentText[row.payment]}</td><td><span className={`pill ${row.voided_at ? 'neutral' : 'good'}`}>{row.voided_at ? 'ยกเลิกแล้ว' : 'ชำระแล้ว'}</span></td><td className="number-cell"><strong>{baht(row.total)}</strong></td><td className="table-action"><button className="icon-button" aria-label={`ดูออเดอร์ ${orderNumber(row)}`} onClick={() => open(row)}><ArrowRight size={18} /></button></td>
      </tr>)}</tbody></table></div> : <div className="table-empty"><ReceiptText size={32} /><strong>{search ? 'ไม่พบออเดอร์ที่ค้นหา' : 'ยังไม่มีออเดอร์ในวันนี้'}</strong></div>}
    </div>
    {order && <Modal title={`ออเดอร์ ${orderNumber(order)}`} onClose={() => setSelected(null)} busy={busy}>
      <div className="form-stack">
        <p className="muted">{thaiDate(day)} · {thaiTime(order.created_at)} น. · {paymentText[order.payment]}</p>
        {order.lines.map((line, index) => <div key={index} className="summary-row"><span>{line.name} · {line.pieces} ลูก × {line.count}</span><strong>{baht(line.amount * line.count)}</strong></div>)}
        <div className="form-summary"><span>ยอดรวม</span><strong>{baht(order.total)}</strong></div>
        {order.paid > order.total && <div className="summary-row"><span>รับเงิน {baht(order.paid)}</span><span>ทอน {baht(order.paid - order.total)}</span></div>}
        {order.note && <p className="muted">หมายเหตุ · {order.note}</p>}
        {order.voided_at ? <p className="banner-error">ยกเลิกแล้ว · {order.void_reason}</p> : voiding ? <form className="form-stack" onSubmit={async (event) => { event.preventDefault(); if (reason.trim() && await commit({ type: 'void', id: order.id, reason: reason.trim() })) setVoiding(false) }}>
          <p className="muted">ระบบจะคืนสต็อกและหักยอดขายออกจากวันที่ขาย</p>
          <Field label="เหตุผลที่ยกเลิก"><input autoFocus required value={reason} maxLength={240} onChange={(event) => setReason(event.target.value)} /></Field><button type="submit" className="button danger" disabled={busy || !reason.trim()}>ยืนยันยกเลิกออเดอร์</button>
        </form> : <button className="button secondary text-danger" onClick={() => setVoiding(true)}>ยกเลิกออเดอร์</button>}
      </div>
    </Modal>}
  </section>
}

const emptyItem: StockItemInput = { id: '', name: '', unit: '', low: 0, per_piece: 0, per_set: 0 }

export function Inventory({ store, day, setDay, busy, commit }: Base) {
  const [stockFilter, setStockFilter] = useState(false)
  const [editor, setEditor] = useState<StockItemInput | null>(null)
  const [adjust, setAdjust] = useState<Stock | null>(null)
  const [deleting, setDeleting] = useState<Stock | null>(null)
  const [direction, setDirection] = useState(1)
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const id = useRef('')
  const activeStock = store.stock.filter((item) => !item.archived_at)
  const low = activeStock.filter((item) => item.balance <= item.low).length
  const movements = store.movements.filter((item) => today(new Date(item.created_at)) === day)
  const existingItem = store.stock.find((item) => item.id === editor?.id)

  function openAdjust(item: Stock) {
    setAdjust(item); setDirection(1); setAmount(''); setDescription(''); id.current = crypto.randomUUID()
  }

  const icon = (item: Stock) => item.balance <= item.low ? <CircleAlert size={16} /> : <Package size={16} />

  return <section className="workspace">
    <Heading title="จัดการสต็อก" description="รับเข้า เบิกออก และกำหนดการตัดสต็อกเมื่อขาย" action={<button className="button primary" onClick={() => setEditor({ ...emptyItem, id: crypto.randomUUID() })}><Plus size={19} /> เพิ่มวัตถุดิบ</button>} />
    <div className="surface">
      <div className="section-toolbar"><div><h2>วัตถุดิบและอุปกรณ์</h2><p>{activeStock.length} รายการ · ใกล้หมด {low} รายการ</p></div><button className={`button secondary ${stockFilter ? 'filter-on' : ''}`} aria-pressed={stockFilter} onClick={() => setStockFilter(!stockFilter)}><CircleAlert size={17} /> ใกล้หมด</button></div>
      <div className="table-scroll"><table><thead><tr><th>รายการ</th><th>คงเหลือ</th><th>เตือนที่</th><th>ตัดต่อ 1 ลูก / ชุด</th><th>สถานะ</th><th className="table-action">จัดการ</th></tr></thead><tbody>
        {activeStock.filter((item) => !stockFilter || item.balance <= item.low).map((item) => <tr key={item.id}>
          <td><strong>{item.name}</strong></td><td><strong>{quantity(item.balance)}</strong> {item.unit}</td><td>{quantity(item.low)} {item.unit}</td><td>{quantity(item.per_piece)} / {quantity(item.per_set)} {item.unit}</td><td><span className={`pill ${item.balance <= item.low ? 'warning' : 'good'}`}>{icon(item)}{item.balance === 0 ? 'หมด' : item.balance <= item.low ? 'ใกล้หมด' : 'พร้อมใช้'}</span></td>
          <td className="table-action"><div className="row-actions"><button className="button secondary compact" onClick={() => openAdjust(item)}><ArrowLeftRight size={15} /> ปรับยอด</button><button className="icon-button" aria-label={`แก้ไข ${item.name}`} onClick={() => setEditor(item)}><Pencil size={17} /></button><button type="button" className="icon-button" aria-label={`ลบ ${item.name}`} onClick={() => setDeleting(item)}><Trash2 size={17} /></button></div></td>
        </tr>)}
      </tbody></table></div>
      {(!activeStock.length || (stockFilter && !low)) && <div className="table-empty"><Package size={32} /><strong>{activeStock.length ? 'ไม่มีวัตถุดิบใกล้หมด' : 'ยังไม่มีวัตถุดิบหรืออุปกรณ์'}</strong></div>}
    </div>
    <div className="surface">
      <div className="section-toolbar"><div><h2>ประวัติการเคลื่อนไหว</h2><p>{thaiDate(day)}</p></div><DateInput day={day} setDay={setDay} /></div>
      {movements.length ? <div className="table-scroll"><table><thead><tr><th>วัตถุดิบ</th><th>รายการ</th><th>เวลา</th><th className="number-cell">จำนวน</th></tr></thead><tbody>{movements.map((entry) => {
        const item = store.stock.find((row) => row.id === entry.item_id)
        return <tr key={entry.id}><td><strong>{item?.name ?? entry.item_id}</strong></td><td>{entry.description}</td><td>{thaiTime(entry.created_at)} น.</td><td className={`number-cell ${entry.delta > 0 ? 'positive' : 'negative'}`}>{entry.delta > 0 ? '+' : ''}{quantity(entry.delta)} {entry.unit ?? item?.unit}</td></tr>
      })}</tbody></table></div> : <div className="table-empty"><ArrowLeftRight size={30} /><strong>ยังไม่มีการเคลื่อนไหวในวันนี้</strong></div>}
    </div>

    {editor && <Modal title={existingItem ? 'แก้ไขวัตถุดิบ' : 'เพิ่มวัตถุดิบ'} busy={busy} onClose={() => setEditor(null)}>
      <form className="form-stack" onSubmit={async (event) => { event.preventDefault(); if (editor.name.trim() && editor.unit.trim() && await commit({ type: 'item', item: { ...editor, name: editor.name.trim(), unit: editor.unit.trim() } })) setEditor(null) }}>
        <div className="form-grid">
          <Field label="ชื่อวัตถุดิบ"><input required autoFocus maxLength={80} value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })} /></Field>
          <Field label="หน่วยนับ"><input required maxLength={24} placeholder="เช่น แพ็ก กล่อง กก." aria-describedby={existingItem ? 'stock-unit-hint' : undefined} value={editor.unit} onChange={(event) => setEditor({ ...editor, unit: event.target.value })} /></Field>
        </div>
        {existingItem && <p id="stock-unit-hint" className="muted">การเปลี่ยนชื่อหน่วยใช้ตัวเลขยอดคงเหลือ จุดเตือน และอัตราตัดสต็อกเดิม</p>}
        <Field label="เตือนเมื่อเหลือไม่เกิน"><input required type="number" step="0.001" min="0" max="999999999" value={editor.low} onChange={(event) => setEditor({ ...editor, low: Number(event.target.value) })} /></Field>
        <div className="form-grid"><Field label="จำนวนที่ตัดต่อไส้กรอก 1 ลูก"><input required type="number" step="0.001" min="0" max="999999999" value={editor.per_piece} onChange={(event) => setEditor({ ...editor, per_piece: Number(event.target.value) })} /></Field><Field label="จำนวนที่ตัดต่อ 1 ชุด"><input required type="number" step="0.001" min="0" max="999999999" value={editor.per_set} onChange={(event) => setEditor({ ...editor, per_set: Number(event.target.value) })} /></Field></div>
        <p className="muted">ใส่ 0 หากเบิกด้วยตนเอง</p><button type="submit" className="button primary" disabled={busy}>บันทึกวัตถุดิบ</button>
      </form>
    </Modal>}
    {adjust && <Modal title={`ปรับยอด ${adjust.name}`} busy={busy} onClose={() => setAdjust(null)}>
      <form className="form-stack" onSubmit={async (event) => { event.preventDefault(); if (description.trim() && await commit({ type: 'adjust', id: id.current, itemId: adjust.id, delta: direction * roundStock(Number(amount)), description: description.trim() })) setAdjust(null) }}>
        <div className="form-summary"><span>คงเหลือ</span><strong>{quantity(adjust.balance)} {adjust.unit}</strong></div>
        <div className="tabs"><button type="button" className={direction === 1 ? 'active' : ''} aria-pressed={direction === 1} onClick={() => setDirection(1)}><ArrowDownLeft size={18} /> รับเข้า</button><button type="button" className={direction === -1 ? 'active' : ''} aria-pressed={direction === -1} onClick={() => setDirection(-1)}><ArrowUpRight size={18} /> เบิกออก</button></div>
        <Field label={`จำนวน (${adjust.unit})`}><input autoFocus required type="number" min="0.001" max={direction === -1 ? adjust.balance : 99999999} step="0.001" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field><Field label="เหตุผลหรือหมายเหตุ"><input required placeholder="เช่น รับจากผู้ขาย" maxLength={240} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
        <button type="submit" className="button primary" disabled={busy || !description.trim()}>บันทึกการปรับยอด</button>
      </form>
    </Modal>}
    {deleting && <Modal title={`ลบ ${deleting.name}`} busy={busy} onClose={() => setDeleting(null)}>
      <form className="form-stack" onSubmit={async (event) => {
        event.preventDefault()
        if (await commit({ type: 'delete-item', itemId: deleting.id })) setDeleting(null)
      }}>
        <p>รายการนี้จะถูกนำออกจากสต็อกและหยุดตัดอัตโนมัติเมื่อขาย ประวัติการเคลื่อนไหวยังดูย้อนหลังได้</p>
        <div className="form-grid">
          <button type="button" className="button secondary" autoFocus disabled={busy} onClick={() => setDeleting(null)}>ยกเลิก</button>
          <button type="submit" className="button danger" disabled={busy}>ยืนยันลบ</button>
        </div>
      </form>
    </Modal>}
  </section>
}

const categories = { income: ['รายรับอื่น', 'ค่าจัดส่ง', 'อื่น ๆ'], expense: ['วัตถุดิบ', 'บรรจุภัณฑ์', 'เชื้อเพลิง', 'ค่าแรง', 'ค่าเช่า', 'อื่น ๆ'] }

export function Finance({ store, day, setDay, busy, commit }: Base) {
  const [entry, setEntry] = useState<Omit<Entry, 'created_at'> | null>(null)
  const [amount, setAmount] = useState('')
  const sales = store.orders.filter((order) => !order.voided_at && today(new Date(order.created_at)) === day)
  const entries = store.entries.filter((row) => row.day === day)
  const revenue = sales.reduce((sum, order) => sum + order.total, 0)
  const income = revenue + entries.filter((row) => row.kind === 'income').reduce((sum, row) => sum + row.amount, 0)
  const expenses = entries.filter((row) => row.kind === 'expense').reduce((sum, row) => sum + row.amount, 0)
  const entriesByTime = [
    ...entries.map((row) => ({ ...row, label: row.description, tag: row.category, sale: false })),
    ...sales.map((order) => ({ id: order.id, created_at: order.created_at, kind: 'income' as const, label: `ยอดขาย ${orderNumber(order)}`, tag: paymentText[order.payment], amount: order.total, sale: true })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at))

  return <section className="workspace">
    <Heading title="รายรับ–รายจ่าย" description="สรุปยอดขายและเงินเข้าออกของร้านในแต่ละวัน" action={<button className="button primary" onClick={() => { setEntry({ id: crypto.randomUUID(), day, kind: 'expense', category: categories.expense[0], description: '', amount: 0 }); setAmount('') }}><Plus size={19} /> บันทึกรายการ</button>} />
    <div className="report-bar"><strong>{thaiDate(day)}</strong><DateInput day={day} setDay={setDay} /></div>
    <div className="metrics">
      <div className="metric"><span className="metric-icon green"><ArrowDownLeft size={22} /></span><div><span>รายรับรวม</span><strong>{baht(income)}</strong><small>จากยอดขาย {baht(revenue)}</small></div></div>
      <div className="metric"><span className="metric-icon orange"><ArrowUpRight size={22} /></span><div><span>รายจ่ายรวม</span><strong>{baht(expenses)}</strong><small>{entries.filter((row) => row.kind === 'expense').length} รายการ</small></div></div>
      <div className="metric"><span className="metric-icon blue"><Wallet size={22} /></span><div><span>เงินสุทธิ</span><strong>{baht(income - expenses)}</strong><small>รายรับหักรายจ่าย</small></div></div>
    </div>
    <div className="surface">
      <div className="section-toolbar"><div><h2>รายการเงินเข้าออก</h2><p>{entriesByTime.length} รายการ</p></div></div>
      {entriesByTime.length ? <div className="table-scroll"><table><thead><tr><th>รายการ</th><th>ประเภท</th><th>หมวดหมู่ / ช่องทาง</th><th className="number-cell">จำนวนเงิน</th></tr></thead><tbody>{entriesByTime.map((row) => <tr key={`${row.sale}-${row.id}`}><td><strong>{row.label}</strong></td><td><span className={`pill ${row.kind === 'income' ? 'good' : 'warning'}`}>{row.kind === 'income' ? 'รายรับ' : 'รายจ่าย'}</span></td><td>{row.tag}</td><td className={`number-cell ${row.kind === 'income' ? 'positive' : 'negative'}`}>{row.kind === 'income' ? '+' : '−'}{baht(row.amount)}</td></tr>)}</tbody></table></div> : <div className="table-empty"><Coins size={34} /><strong>ยังไม่มีรายรับหรือรายจ่ายในวันนี้</strong></div>}
    </div>
    {entry && <Modal title="บันทึกรายรับ–รายจ่าย" onClose={() => setEntry(null)} busy={busy}>
      <form className="form-stack" onSubmit={async (event: FormEvent) => { event.preventDefault(); if (entry.description.trim() && await commit({ type: 'entry', entry: { ...entry, amount: satang(amount), description: entry.description.trim() } })) { setDay(entry.day); setEntry(null) } }}>
        <div className="tabs">{(['income', 'expense'] as const).map((kind) => <button key={kind} type="button" className={entry.kind === kind ? 'active' : ''} aria-pressed={entry.kind === kind} onClick={() => setEntry({ ...entry, kind, category: categories[kind][0] })}>{kind === 'income' ? 'รายรับ' : 'รายจ่าย'}</button>)}</div>
        <div className="form-grid"><Field label="วันที่"><input required type="date" max={today()} value={entry.day} onChange={(event) => setEntry({ ...entry, day: event.target.value })} /></Field><Field label="จำนวนเงิน (บาท)"><input autoFocus required type="number" min="0.01" max="10000000000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field></div>
        <Field label="หมวดหมู่"><select value={entry.category} onChange={(event) => setEntry({ ...entry, category: event.target.value })}>{categories[entry.kind].map((category) => <option key={category}>{category}</option>)}</select></Field>
        <Field label="รายละเอียด"><input required maxLength={240} placeholder="เช่น ซื้อผักกาด" value={entry.description} onChange={(event) => setEntry({ ...entry, description: event.target.value })} /></Field>
        <button type="submit" className="button primary" disabled={busy || !entry.description.trim()}>บันทึกรายการ</button>
      </form>
    </Modal>}
  </section>
}
