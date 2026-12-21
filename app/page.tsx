import { Suspense } from 'react'
import PosApp from '@/components/pos-app'
import { databaseMode, getShopUser } from '@/lib/neon'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const initial = databaseMode === 'neon'
    ? await getShopUser().then((user) => ({ user, error: '' })).catch(() => ({ user: null, error: 'ตรวจสอบการเข้าสู่ระบบกับ Neon ไม่สำเร็จ' }))
    : { user: null, error: '' }
  return <Suspense fallback={<div className="startup">กำลังเปิดหน้าร้าน…</div>}>
    <PosApp mode={databaseMode} initialUser={initial.user} initialError={initial.error} />
  </Suspense>
}
