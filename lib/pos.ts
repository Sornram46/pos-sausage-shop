export type Preset = { id: string; name: string; pieces: number; amount: number }
export type Settings = { name: string; product: string; unitPrice: number; minimum: number; presets: Preset[]; cash: boolean; transfer: boolean }
export type StockItemInput = { id: string; name: string; unit: string; low: number; per_piece: number; per_set: number }
export type Stock = StockItemInput & { balance: number; archived_at?: string | null }
export type Payment = 'cash' | 'transfer'
export type CartLine = { preset: string | null; pieces: number; count: number }
export type OrderLine = CartLine & { name: string; amount: number }
export type Order = { id: string; number: number; created_at: string; lines: OrderLine[]; total: number; paid: number; payment: Payment; note: string; voided_at: string | null; void_reason: string; usage: Record<string, number> }
export type Entry = { id: string; day: string; created_at: string; kind: 'income' | 'expense'; category: string; description: string; amount: number }
export type Movement = { id: string; created_at: string; item_id: string; delta: number; description: string; unit?: string | null }
export type Store = { settings: Settings; stock: Stock[]; orders: Order[]; entries: Entry[]; movements: Movement[] }
export type ShopUser = { id: string; email: string }
export type Command =
  | { type: 'checkout'; id: string; lines: CartLine[]; total: number; paid: number; payment: Payment; note: string }
  | { type: 'void'; id: string; reason: string }
  | { type: 'settings'; settings: Settings }
  | { type: 'item'; item: StockItemInput }
  | { type: 'delete-item'; itemId: string }
  | { type: 'adjust'; id: string; itemId: string; delta: number; description: string }
  | { type: 'entry'; entry: Omit<Entry, 'created_at'> }

export const defaultSettings: Settings = {
  name: 'เตาถ่าน', product: 'ไส้กรอกอีสาน', unitPrice: 200, minimum: 0, cash: true, transfer: true,
  presets: [20, 30, 40, 50, 100].map((price) => ({ id: `set-${price}`, name: `ชุด ${price} บาท`, amount: price * 100, pieces: price / 2 })),
}

const initialStock: Stock[] = [
  { id: 'sausage', name: 'ไส้กรอก', unit: 'ลูก', balance: 480, low: 100, per_piece: 1, per_set: 0 },
  { id: 'cabbage', name: 'ผักกาด', unit: 'กก.', balance: 4.5, low: 1, per_piece: 0, per_set: 0 },
  { id: 'chili', name: 'พริก', unit: 'กก.', balance: 0.35, low: 0.5, per_piece: 0, per_set: 0 },
  { id: 'ginger', name: 'ขิง', unit: 'กก.', balance: 1.5, low: 0.5, per_piece: 0, per_set: 0 },
  { id: 'bag', name: 'ถุง', unit: 'ใบ', balance: 160, low: 30, per_piece: 0, per_set: 1 },
  { id: 'pick', name: 'ไม้จิ้ม', unit: 'อัน', balance: 240, low: 40, per_piece: 0, per_set: 1 },
  { id: 'charcoal', name: 'ถ่านหิน', unit: 'กก.', balance: 10, low: 2, per_piece: 0, per_set: 0 },
]

export const demoStore: Store = { settings: defaultSettings, stock: initialStock, orders: [], entries: [], movements: [] }
export const emptyStore: Store = { ...demoStore, stock: [] }
export const moneyNumber = (amount: number) => (amount / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })
export const baht = (amount: number) => `฿${moneyNumber(amount)}`
export const satang = (value: string) => Math.round(Number(value) * 100)
export const quantity = (value: number) => Number(value).toLocaleString('en-US', { maximumFractionDigits: 3 })
export const roundStock = (value: number) => Math.round(value * 1000) / 1000
export const today = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
export const thaiDate = (day: string) => new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${day}T12:00:00+07:00`))
export const thaiTime = (timestamp: string) => new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }).format(new Date(timestamp))
export const orderNumber = (order: Order) => `#${String(order.number).padStart(4, '0')}`
export const paymentText = { cash: 'เงินสด', transfer: 'เงินโอน' }

export function priceCart(lines: CartLine[], settings: Settings): OrderLine[] {
  if (lines.length > 300) throw new Error('ออเดอร์หนึ่งมีชุดสินค้าได้สูงสุด 300 รายการ')
  let total = 0
  return lines.map((line) => {
    const preset = settings.presets.find((item) => item.id === line.preset)
    const pieces = preset?.pieces ?? line.pieces
    const amount = preset?.amount ?? pieces * settings.unitPrice
    if (line.preset && !preset) throw new Error('ชุดราคานี้ไม่พร้อมขายแล้ว')
    if (!Number.isInteger(pieces) || pieces < 1 || pieces > 100000 || !Number.isInteger(line.count) || line.count < 1 || line.count > 999) throw new Error('จำนวนสินค้าไม่ถูกต้อง')
    if (!preset && amount < settings.minimum) throw new Error(`ยอดสั่งขั้นต่ำ ${baht(settings.minimum)}`)
    total += line.count * amount
    if (total > 1000000000000) throw new Error('ยอดออเดอร์เกินวงเงินที่ระบบรองรับ')
    return { ...line, name: preset?.name ?? 'กำหนดเอง', pieces, amount }
  })
}

export function applyDemo(store: Store, command: Command): Store {
  const now = new Date().toISOString()
  switch (command.type) {
    case 'settings':
      return { ...store, settings: command.settings }
    case 'item': {
      const current = store.stock.find((item) => item.id === command.item.id)
      if (current?.archived_at) throw new Error('วัตถุดิบนี้ถูกลบแล้ว')
      const item = { ...command.item, balance: current?.balance ?? 0 }
      const stock = current ? store.stock.map((row) => row.id === item.id ? item : row) : [...store.stock, item]
      const movements = current && current.unit !== item.unit
        ? store.movements.map((entry) => entry.item_id === item.id && entry.unit == null ? { ...entry, unit: current.unit } : entry)
        : store.movements
      return { ...store, stock, movements }
    }
    case 'delete-item': {
      const item = store.stock.find((row) => row.id === command.itemId)
      if (!item) throw new Error('ไม่พบวัตถุดิบ')
      if (item.archived_at) return store
      return { ...store, stock: store.stock.map((row) => row.id === item.id ? { ...row, archived_at: now } : row) }
    }
    case 'adjust': {
      if (store.movements.some((item) => item.id === command.id)) return store
      const item = store.stock.find((row) => row.id === command.itemId)
      if (item?.archived_at) throw new Error('วัตถุดิบนี้ถูกลบแล้ว')
      if (!item || !command.delta || item.balance + command.delta < 0) throw new Error('จำนวนสต็อกไม่เพียงพอ')
      return {
        ...store,
        stock: store.stock.map((row) => row.id === item.id ? { ...row, balance: roundStock(row.balance + command.delta) } : row),
        movements: [{ id: command.id, item_id: item.id, delta: command.delta, description: command.description, created_at: now }, ...store.movements],
      }
    }
    case 'entry':
      if (store.entries.some((entry) => entry.id === command.entry.id)) return store
      return { ...store, entries: [{ ...command.entry, created_at: now }, ...store.entries] }
    case 'checkout': {
      if (store.orders.some((order) => order.id === command.id)) return store
      const lines = priceCart(command.lines, store.settings)
      const total = lines.reduce((sum, line) => sum + line.count * line.amount, 0)
      if (!total || total !== command.total) throw new Error('ราคามีการเปลี่ยนแปลง กรุณาตรวจสอบออเดอร์')
      if (!store.settings[command.payment] || command.paid < total || (command.payment === 'transfer' && command.paid !== total)) throw new Error('ตรวจสอบยอดและช่องทางชำระเงิน')
      const pieces = lines.reduce((sum, line) => sum + line.pieces * line.count, 0)
      const sets = lines.reduce((sum, line) => sum + line.count, 0)
      const order: Order = { id: command.id, number: (store.orders[0]?.number ?? 0) + 1, created_at: now, lines, total, paid: command.paid, payment: command.payment, note: command.note, voided_at: null, void_reason: '', usage: {} }
      const stock = store.stock.map((item) => {
        if (item.archived_at) return item
        const used = roundStock(item.per_piece * pieces + item.per_set * sets)
        if (used > item.balance) throw new Error(`สต็อก ${item.name} ไม่เพียงพอ`)
        if (used > 0) order.usage[item.id] = used
        return { ...item, balance: roundStock(item.balance - used) }
      })
      const movements = Object.entries(order.usage).map(([item_id, used]) => ({ id: `${order.id}-${item_id}`, item_id, delta: -used, description: `ขาย ${orderNumber(order)}`, created_at: now }))
      return { ...store, stock, orders: [order, ...store.orders], movements: [...movements, ...store.movements] }
    }
    case 'void': {
      const order = store.orders.find((row) => row.id === command.id)
      if (!order || order.voided_at) return store
      const stock = store.stock.map((item) => ({ ...item, balance: roundStock(item.balance + (order.usage[item.id] ?? 0)) }))
      const movements = Object.entries(order.usage).map(([item_id, used]) => ({ id: `void-${order.id}-${item_id}`, item_id, delta: used, description: `คืนสต็อก ${orderNumber(order)}`, created_at: now }))
      const orders = store.orders.map((row) => row.id === order.id ? { ...row, voided_at: now, void_reason: command.reason } : row)
      return { ...store, stock, orders, movements: [...movements, ...store.movements] }
    }
  }
}
