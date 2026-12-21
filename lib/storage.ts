import { applyDemo, demoStore, type Command, type Store } from './pos'

const demoKey = 'tao-than-pos-demo-v1'

export function readDemo(): Store {
  const value = localStorage.getItem(demoKey)
  return value ? JSON.parse(value) as Store : demoStore
}

export async function changeDemo(command: Command): Promise<Store> {
  const write = () => {
    const updated = applyDemo(readDemo(), command)
    localStorage.setItem(demoKey, JSON.stringify(updated))
    return updated
  }
  return navigator.locks ? navigator.locks.request(demoKey, write) : write()
}

export class CloudError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

async function cloudRequest<T>(url: string, owner: string, command?: Command): Promise<T> {
  const headers = new Headers({ 'x-pos-owner': owner })
  if (command) headers.set('Content-Type', 'application/json')
  const response = await fetch(url, { headers, cache: 'no-store', method: command ? 'POST' : 'GET', body: command ? JSON.stringify(command) : undefined })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new CloudError(data?.error ?? 'เชื่อมต่อระบบร้านไม่สำเร็จ', response.status)
  return data as T
}

export function readCloud(day: string, owner: string) {
  return cloudRequest<Store>(`/api/pos?day=${encodeURIComponent(day)}`, owner)
}

export function changeCloud(command: Command, owner: string) {
  return cloudRequest<{ saved: true }>('/api/pos', owner, command)
}
