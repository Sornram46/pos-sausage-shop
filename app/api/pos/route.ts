import { NeonDbError } from '@neondatabase/serverless'
import { applyCommand, databaseMode, getShopUser, snapshot } from '@/lib/neon'
import type { Command } from '@/lib/pos'

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function handle(request: Request, action: (owner: string) => Promise<Response>) {
  if (databaseMode !== 'neon') return reply({ error: 'ยังไม่ได้ตั้งค่าฐานข้อมูล Neon' }, 503)
  let user
  try { user = await getShopUser() }
  catch { return reply({ error: 'ตรวจสอบการเข้าสู่ระบบกับ Neon ไม่สำเร็จ' }, 503) }
  if (!user || request.headers.get('x-pos-owner') !== user.id) return reply({ error: 'กรุณาเข้าสู่ระบบอีกครั้ง' }, 401)

  try { return await action(user.id) }
  catch (error) {
    if (error instanceof NeonDbError && error.code === 'P0001') return reply({ error: error.message }, 422)
    if (error instanceof NeonDbError && /^(22|23)/.test(error.code ?? '')) return reply({ error: 'ข้อมูลที่ส่งไม่ถูกต้อง กรุณาตรวจสอบรายการ' }, 422)
    return reply({ error: 'เชื่อมต่อหรืออ่านข้อมูลร้านจาก Neon ไม่สำเร็จ' }, 503)
  }
}

export async function GET(request: Request) {
  return handle(request, async (owner) => {
    const day = new URL(request.url).searchParams.get('day') ?? ''
    const date = new Date(`${day}T00:00:00Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day || day.startsWith('0000')) {
      return reply({ error: 'กรุณาเลือกวันที่ให้ถูกต้อง' }, 400)
    }
    return reply(await snapshot(owner, day))
  })
}

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reply({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' }, 415)
  return handle(request, async (owner) => {
    const command: unknown = await request.json().catch(() => null)
    if (!command || typeof command !== 'object' || !('type' in command) || typeof command.type !== 'string') {
      return reply({ error: 'รูปแบบรายการไม่ถูกต้อง' }, 400)
    }
    await applyCommand(owner, command as Command)
    return reply({ saved: true })
  })
}
