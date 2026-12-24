'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronRight, CircleAlert, CircleCheck, ClipboardList, FlaskConical, LogOut, Package, Settings2, Store as StoreIcon, Wallet, X } from 'lucide-react'
import { signOut } from '@/app/auth-actions'
import { type CartLine, type Command, type ShopUser, type Store, demoStore, emptyStore, thaiDate, today } from '@/lib/pos'
import { changeCloud, changeDemo, CloudError, readCloud, readDemo } from '@/lib/storage'
import { Brand, ErrorContext } from './ui'
import { Sales } from './sales'
import { Finance, Inventory, Orders } from './operations'
import SettingsView from './settings'
import ShopAuth from './shop-auth'

const navigation = [
  { id: 'sales', title: 'ขายหน้าร้าน', short: 'ขาย', icon: StoreIcon },
  { id: 'orders', title: 'ประวัติออเดอร์', short: 'ออเดอร์', icon: ClipboardList },
  { id: 'stock', title: 'จัดการสต็อก', short: 'สต็อก', icon: Package },
  { id: 'finance', title: 'รายรับ–รายจ่าย', short: 'บัญชี', icon: Wallet },
  { id: 'settings', title: 'ตั้งค่าร้าน', short: 'ตั้งค่า', icon: Settings2 },
] as const
type View = typeof navigation[number]['id']
export default function PosApp({ mode, initialUser, initialError }: { mode: 'demo' | 'neon' | 'incomplete'; initialUser: ShopUser | null; initialError: string }) {
  const demoMode = mode === 'demo'
  const params = useSearchParams()
  const current = navigation.find((item) => item.id === params.get('view')) ?? navigation[0]
  const [store, setStore] = useState<Store>(demoMode ? demoStore : emptyStore)
  const [businessDay, setBusinessDay] = useState(() => today())
  const [day, setDay] = useState(businessDay)
  const [cart, setCart] = useState<CartLine[]>([])
  const [user, setUser] = useState(initialUser)
  const [authError, setAuthError] = useState(initialError)
  const [loaded, setLoaded] = useState(demoMode)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const inFlight = useRef(false)
  const low = store.stock.filter((item) => !item.archived_at && item.balance <= item.low).length

  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentDay = today()
      setBusinessDay((previous) => previous === currentDay ? previous : currentDay)
    }, 30000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!demoMode) return
    const read = () => {
      try { setStore(readDemo()) } catch { setLoadError('เปิดข้อมูลทดลองในเบราว์เซอร์ไม่ได้') }
    }
    read()
    window.addEventListener('storage', read)
    return () => window.removeEventListener('storage', read)
  }, [demoMode])

  useEffect(() => {
    if (!user) return
    let active = true
    readCloud(day, user.id).then((data) => {
      if (active) { setStore(data); setLoaded(true); setLoadError('') }
    }).catch((cause: Error) => {
      if (!active) return
      if (cause instanceof CloudError && cause.status === 401) resetUser(cause.message)
      else setLoadError(cause.message)
    })
    return () => { active = false }
  }, [user, day, refresh])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 4000)
    return () => window.clearTimeout(timer)
  }, [notice])

  function navigate(view: View) {
    if (view === current.id) return
    setError('')
    if (view === 'orders') setDay(businessDay)
    window.history.pushState(null, '', view === 'sales' ? '/' : `/?view=${view}`)
    window.scrollTo(0, 0)
  }

  function resetUser(message = '') {
    setUser(null)
    setStore(emptyStore)
    setCart([])
    setLoaded(false)
    setLoadError('')
    setError('')
    setNotice('')
    setAuthError(message)
  }

  async function logOut() {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    try {
      const result = await signOut()
      if (result.error) setError(result.error)
      else resetUser()
    } catch { setError('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง') }
    finally { inFlight.current = false; setBusy(false) }
  }

  async function commit(command: Command) {
    if (inFlight.current) return false
    if (loadError) { setError(loadError); return false }
    inFlight.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (demoMode) setStore(await changeDemo(command))
      else if (user) { await changeCloud(command, user.id); setRefresh((value) => value + 1) }
      else return false
      if (command.type === 'delete-item') setNotice('ลบวัตถุดิบแล้ว')
      else if (command.type !== 'checkout') setNotice(command.type === 'void' ? 'ยกเลิกออเดอร์แล้ว' : 'บันทึกข้อมูลแล้ว')
      return true
    } catch (cause) {
      if (cause instanceof CloudError && cause.status === 401) resetUser(cause.message)
      else {
        setError((cause as Error).message)
        if (!demoMode) setRefresh((value) => value + 1)
      }
      return false
    } finally {
      setBusy(false)
      inFlight.current = false
    }
  }

  if (mode === 'incomplete') return <div className="startup">กรุณาตั้งค่า Neon ใน .env.local ให้ครบ และใช้ Cookie Secret อย่างน้อย 32 ตัวอักษร</div>
  if (!demoMode && !user) return <ShopAuth initialError={authError} onSignIn={(account) => { setAuthError(''); setUser(account) }} />

  const base = { store, day, setDay, busy, commit }

  return <ErrorContext.Provider value={{ error, clear: () => setError('') }}>
    <div className="app-shell">
      <aside className="sidebar" aria-label="เมนูหลัก">
        <Brand name={store.settings.name} />
        <nav className="desktop-nav" aria-label="เมนูหลัก">
          {navigation.map((item, index) => <div key={item.id}>
            {(index === 0 || index === 2) && <p className="nav-group">{index === 0 ? 'หน้าร้าน' : 'จัดการร้าน'}</p>}
            <a href={item.id === 'sales' ? '/' : `/?view=${item.id}`} aria-current={current.id === item.id ? 'page' : undefined} className={`nav-link ${current.id === item.id ? 'active' : ''}`} onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(item.id) } }}><item.icon size={20} /><span>{item.title}</span>{current.id === item.id && <ChevronRight size={16} className="nav-arrow" />}</a>
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          {low > 0 && <button type="button" className="stock-alert" onClick={() => navigate('stock')}><CircleAlert size={19} /><span><strong>สต็อกใกล้หมด</strong><small>{low} รายการที่ควรตรวจสอบ</small></span><ChevronRight size={15} /></button>}
          <div className="sidebar-profile"><span className="avatar"><StoreIcon size={17} /></span><div><strong>หน้าร้าน</strong><small>{user?.email ?? 'เครื่องขายหลัก'}</small></div>{!demoMode && <button type="button" className="icon-button sign-out" disabled={busy} onClick={() => void logOut()} aria-label="ออกจากระบบ"><LogOut size={18} /></button>}</div>
        </div>
      </aside>

      <div className="app-body">
        <header className="topbar">
          <div className="desktop-location"><current.icon size={18} /><span>{current.title}</span></div>
          <div className="mobile-brand"><Brand name={store.settings.name} /></div>
          <div className="topbar-meta">
            <span className="header-date"><CalendarDays size={17} /> {thaiDate(businessDay)}</span>
            <span className={`connection ${demoMode ? 'demo' : ''}`} title={demoMode ? 'ข้อมูลทดลองเก็บในเบราว์เซอร์นี้' : 'ใช้ฐานข้อมูล Neon'}>{demoMode ? <FlaskConical size={15} /> : <span className="connection-dot" />}{demoMode ? 'โหมดทดลอง' : 'Neon'}</span>
            {!demoMode && <button className="icon-button mobile-signout" disabled={busy} onClick={() => void logOut()} aria-label="ออกจากระบบ"><LogOut size={18} /></button>}
          </div>
        </header>
        <main className="app-main" id="main-content">
          {loadError && <div role="alert" className="banner-error app-error"><span>{loadError}</span><button className="button secondary compact" onClick={() => { setLoadError(''); if (demoMode) window.location.reload(); else setRefresh((value) => value + 1) }}>ลองอีกครั้ง</button></div>}
          {error && <div className="banner-error app-error action-error"><span>{error}</span><button className="icon-button" onClick={() => setError('')} aria-label="ปิดข้อความ"><X size={18} /></button></div>}
          {!loaded ? <p className="startup">{loadError ? 'เปิดข้อมูลร้านไม่สำเร็จ' : 'กำลังโหลดข้อมูลร้าน…'}</p> : current.id === 'sales' ? <Sales settings={store.settings} cart={cart} setCart={setCart} commit={commit} busy={busy} navigate={navigate} />
            : current.id === 'orders' ? <Orders {...base} />
            : current.id === 'stock' ? <Inventory {...base} />
            : current.id === 'finance' ? <Finance {...base} />
            : <SettingsView settings={store.settings} busy={busy} commit={commit} />}
        </main>
      </div>
      <nav className="mobile-nav" aria-label="เมนูหลักบนมือถือ">
        {navigation.map((item) => <a key={item.id} href={item.id === 'sales' ? '/' : `/?view=${item.id}`} aria-current={current.id === item.id ? 'page' : undefined} className={current.id === item.id ? 'active' : ''} onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(item.id) } }}><item.icon size={20} /><span>{item.short}</span></a>)}
      </nav>
      {notice && <div className="toast" role="status"><CircleCheck size={21} /> {notice}</div>}
    </div>
  </ErrorContext.Provider>
}

