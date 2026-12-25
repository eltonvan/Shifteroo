import { render, screen, fireEvent } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Kiosk from '../pages/Kiosk'
import { clockedInAt, flushQueue, loadQueue, pinVerifier } from '../services/kiosk'

const { post, get } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }))
vi.mock('axios', () => ({
  default: {
    create: () => ({ post, get, defaults: {}, interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } }),
  },
}))

const device = { device_token: 'tok', company_name: 'Alpha', location_name: 'Mitte' }

const enterPin = () => {
  for (const d of '1234') fireEvent.click(screen.getByRole('button', { name: d }))
  fireEvent.click(screen.getByRole('button', { name: 'OK' }))
}

describe('Kiosk', () => {
  beforeEach(() => {
    localStorage.clear()
    post.mockReset()
    get.mockReset()
    get.mockResolvedValue({ data: { kdf: { salt: '', iterations: 1 }, employees: [] } })
  })

  it('pairs an unpaired device and remembers it', async () => {
    post.mockResolvedValueOnce({ data: device })
    render(<Kiosk />)
    fireEvent.change(screen.getByLabelText('Kopplungscode'), { target: { value: 'abc123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verbinden' }))

    expect(await screen.findByText('PIN eingeben')).toBeInTheDocument()
    expect(post).toHaveBeenCalledWith('/kiosk/pair/', { code: 'ABC123' })
    expect(JSON.parse(localStorage.getItem('kiosk_device')!)).toEqual(device)
  })

  it('requires a break answer before clocking out and sends it', async () => {
    localStorage.setItem('kiosk_device', JSON.stringify(device))
    post.mockImplementation(async (path: string, body: any) =>
      path === '/kiosk/identify/'
        ? { data: { employee_id: 7, display_name: 'Anna', clocked_in_at: new Date(Date.now() - 7 * 3_600_000).toISOString() } }
        : { data: { results: body.punches.map((p: any) => ({ client_id: p.client_id, status: 'OK', message: '', at: p.at })) } },
    )
    render(<Kiosk />)
    enterPin()

    const out = await screen.findByRole('button', { name: 'Ausstempeln' })
    expect(out).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '15' }))
    expect(screen.getByText(/mindestens 30 Minuten/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '30' }))
    fireEvent.click(out)

    expect(await screen.findByRole('status')).toHaveTextContent('Anna: ausgestempelt')
    const [path, body] = post.mock.lastCall!
    expect(path).toBe('/kiosk/sync/')
    expect(body.punches[0]).toMatchObject({ employee_id: 7, action: 'OUT', break_minutes: 30 })
    expect(JSON.parse(localStorage.getItem('kiosk_queue')!)).toEqual([])
  })

  it('checks the PIN and queues the punch while offline, then sends it', async () => {
    localStorage.setItem('kiosk_device', JSON.stringify(device))
    const kdf = { salt: btoa('salt'), iterations: 1000 }
    localStorage.setItem('kiosk_roster', JSON.stringify({
      kdf,
      employees: [{ employee_id: 7, display_name: 'Anna', clocked_in_at: null, verifier: await pinVerifier('1234', kdf) }],
    }))
    const offline = { code: 'ERR_NETWORK' }
    post.mockRejectedValue(offline)
    get.mockRejectedValue(offline)
    render(<Kiosk />)
    enterPin()

    fireEvent.click(await screen.findByRole('button', { name: 'Einstempeln' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Offline gespeichert')
    expect(screen.getByText(/1 Buchung wartet/)).toBeInTheDocument()
    expect(clockedInAt(7, null)).not.toBeNull()

    post.mockImplementation(async (_path: string, body: any) => ({
      data: { results: body.punches.map((p: any) => ({ client_id: p.client_id, status: 'OK', message: '', at: p.at })) },
    }))
    await flushQueue()
    expect(loadQueue()).toEqual([])
  })

  it('lets others clock in after somebody guessed too many PINs', async () => {
    localStorage.setItem('kiosk_device', JSON.stringify(device))
    const kdf = { salt: btoa('salt'), iterations: 1000 }
    const roster = { kdf, employees: [{ employee_id: 7, display_name: 'Anna', clocked_in_at: null, verifier: await pinVerifier('1234', kdf) }] }
    get.mockResolvedValue({ data: roster })
    localStorage.setItem('kiosk_roster', JSON.stringify(roster))
    post.mockRejectedValue({ response: { status: 429, data: {} } })
    render(<Kiosk />)
    enterPin()
    expect(await screen.findByRole('button', { name: 'Einstempeln' })).toBeInTheDocument()
    expect(screen.queryByText(/Offline/)).toBeNull()
  })

  it('forgets a revoked device', async () => {
    localStorage.setItem('kiosk_device', JSON.stringify(device))
    post.mockRejectedValueOnce({ response: { status: 403, data: {} } })
    render(<Kiosk />)
    enterPin()

    expect(await screen.findByText(/deaktiviert/)).toBeInTheDocument()
    expect(localStorage.getItem('kiosk_device')).toBeNull()
  })
})
