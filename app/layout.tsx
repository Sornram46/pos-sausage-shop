import type { Metadata } from 'next'
import '@fontsource-variable/noto-sans-thai'
import '@fontsource-variable/manrope'
import './globals.css'

export const metadata: Metadata = {
  title: 'เตาถ่าน | ระบบขายหน้าร้าน',
  description: 'ระบบขายไส้กรอก จัดการสต็อก และบันทึกรายรับรายจ่ายประจำวัน',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="th"><body>{children}</body></html>
}
