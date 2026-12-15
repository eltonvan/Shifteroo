import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushQueue, kioskApi, loadQueue, loadRejected, queuePunch, type Punch } from '../services/kiosk'

const punch = (id: string): Punch => ({ client_id: id, employee_id: 1, action: 'IN', at: new Date().toISOString() })
const refused = () => Object.assign(new Error('bad'), { response: { status: 400, data: {} } })

describe('punch queue', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('sets aside a punch the server calls invalid so the others still go through', async () => {
    ;['good-1', 'bad', 'good-2'].forEach((id) => queuePunch(punch(id)))
    vi.spyOn(kioskApi, 'post').mockImplementation(async (_url, body: any) => {
      if (body.punches.some((p: Punch) => p.client_id === 'bad')) throw refused()
      return { data: { results: body.punches.map((p: Punch) => ({ client_id: p.client_id, status: 'OK', message: '', at: p.at })) } }
    })

    const results = await flushQueue()

    expect(results.map((r) => [r.client_id, r.status])).toEqual([
      ['good-1', 'OK'], ['bad', 'CONFLICT'], ['good-2', 'OK'],
    ])
    expect(loadQueue()).toEqual([])
    expect(loadRejected().map((p) => p.client_id)).toEqual(['bad'])
  })

  it('keeps everything when the server cannot be reached', async () => {
    queuePunch(punch('a'))
    vi.spyOn(kioskApi, 'post').mockRejectedValue(new Error('Network Error'))
    await expect(flushQueue()).rejects.toThrow()
    expect(loadQueue().map((p) => p.client_id)).toEqual(['a'])
  })
})
