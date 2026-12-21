'use client'

import { Banknote, Plus, Save, ScanLine, Store, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { satang, type Command, type Settings } from '@/lib/pos'
import { Field, Heading } from './ui'

export default function SettingsView({ settings, busy, commit }: { settings: Settings; busy: boolean; commit: (command: Command) => Promise<boolean> }) {
  const [draft, setDraft] = useState(settings)
  const [problem, setProblem] = useState('')
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings)

  return <section className="workspace">
    <form className="settings-form" onSubmit={async (event) => {
      event.preventDefault()
      const clean = { ...draft, name: draft.name.trim(), product: draft.product.trim(), presets: draft.presets.map((item) => ({ ...item, name: item.name.trim() })) }
      if (!clean.name || !clean.product || clean.presets.some((item) => !item.name)) { setProblem('กรุณาระบุชื่อร้าน สินค้า และชื่อชุดให้ครบ'); return }
      if (!clean.cash && !clean.transfer) { setProblem('เลือกช่องทางชำระเงินอย่างน้อยหนึ่งช่องทาง'); return }
      setProblem('')
      if (await commit({ type: 'settings', settings: clean })) setDraft(clean)
    }}>
      <Heading title="ตั้งค่าร้าน" description="ปรับชื่อร้าน ราคาขาย ชุดสินค้า และช่องทางชำระเงิน" action={<button type="submit" className="button primary" disabled={busy || !dirty}><Save size={18} /> บันทึกการตั้งค่า</button>} />
      {problem && <p role="alert" className="banner-error">{problem}</p>}
      <div className="surface">
        <div className="section-toolbar"><div><h2><Store size={20} /> ข้อมูลร้านและราคา</h2></div></div>
        <div className="form-grid section-fields">
          <Field label="ชื่อร้าน"><input maxLength={60} required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></Field>
          <Field label="ชื่อสินค้า"><input maxLength={60} required value={draft.product} onChange={(event) => setDraft({ ...draft, product: event.target.value })} /></Field>
          <Field label="ราคาต่อลูก (บาท)"><input type="number" min="0.01" max="100000" step="0.01" required value={draft.unitPrice / 100} onChange={(event) => setDraft({ ...draft, unitPrice: satang(event.target.value) })} /></Field>
          <Field label="ยอดขั้นต่ำสำหรับชุดกำหนดเอง (บาท)"><input type="number" min="0" max="100000" step="0.01" required value={draft.minimum / 100} onChange={(event) => setDraft({ ...draft, minimum: satang(event.target.value) })} /></Field>
        </div>
      </div>
      <div className="surface">
        <div className="section-toolbar"><div><h2>ชุดพร้อมขาย</h2><p>ราคาชุดและจำนวนลูกกำหนดแยกกันได้</p></div><button className="button secondary" type="button" disabled={draft.presets.length >= 30} onClick={() => setDraft({ ...draft, presets: [...draft.presets, { id: crypto.randomUUID(), name: '', pieces: 10, amount: 2000 }] })}><Plus size={18} /> เพิ่มชุด</button></div>
        <div className="section-fields preset-fields">
          {draft.presets.map((item, index) => <div className="preset-fields-row" key={item.id}>
            <Field label="ชื่อชุด"><input placeholder="ชื่อชุด" maxLength={60} required value={item.name} onChange={(event) => setDraft({ ...draft, presets: draft.presets.map((row, i) => i === index ? { ...row, name: event.target.value } : row) })} /></Field>
            <Field label="จำนวนลูก"><input type="number" min="1" max="100000" step="1" required value={item.pieces} onChange={(event) => setDraft({ ...draft, presets: draft.presets.map((row, i) => i === index ? { ...row, pieces: Number(event.target.value) } : row) })} /></Field>
            <Field label="ราคา (บาท)"><input type="number" min="0.01" max="100000" step="0.01" required value={item.amount / 100} onChange={(event) => setDraft({ ...draft, presets: draft.presets.map((row, i) => i === index ? { ...row, amount: satang(event.target.value) } : row) })} /></Field>
            <button type="button" className="icon-button text-danger" aria-label={`ลบชุด ${item.name || 'ใหม่'}`} onClick={() => setDraft({ ...draft, presets: draft.presets.filter((row) => row.id !== item.id) })}><Trash2 size={19} /></button>
          </div>)}
          {!draft.presets.length && <p className="muted">ยังไม่มีชุดพร้อมขาย</p>}
        </div>
      </div>
      <div className="surface">
        <div className="section-toolbar"><div><h2>ช่องทางชำระเงิน</h2></div></div>
        <div className="section-fields payment-settings">
          <label className="toggle-row"><Banknote size={20} /><span>เงินสด</span><input type="checkbox" checked={draft.cash} onChange={(event) => setDraft({ ...draft, cash: event.target.checked })} /></label>
          <label className="toggle-row"><ScanLine size={20} /><span>เงินโอน</span><input type="checkbox" checked={draft.transfer} onChange={(event) => setDraft({ ...draft, transfer: event.target.checked })} /></label>
        </div>
      </div>
    </form>
  </section>
}
