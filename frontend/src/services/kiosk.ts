// The tablet's storage and offline logic. Every clock action is written to a
// local queue first and removed only once the server has answered for it.
import axios from 'axios'
import api from './api'

// Deliberately not the shared api client: the tablet authenticates as a device,
// never with a person's login.
export const kioskApi = axios.create({ baseURL: api.defaults.baseURL, timeout: 8000 })

const DEVICE = 'kiosk_device'
const ROSTER = 'kiosk_roster'
const QUEUE = 'kiosk_queue'
const REJECTED = 'kiosk_rejected'

export interface Device {
  device_token: string
  company_name: string
  location_name: string
}

export interface RosterEntry {
  employee_id: number
  display_name: string
  verifier: string
  clocked_in_at: string | null
}

export interface Roster {
  kdf: { salt: string; iterations: number }
  employees: RosterEntry[]
}

export interface Punch {
  client_id: string
  employee_id: number
  action: 'IN' | 'OUT'
  at: string
  break_minutes?: number
}

export interface PunchResult {
  client_id: string
  status: 'OK' | 'CONFLICT'
  message: string
  at: string
}

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}

const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))

export const loadDevice = () => read<Device | null>(DEVICE, null)
export const saveDevice = (device: Device) => write(DEVICE, device)
export const loadRoster = () => read<Roster | null>(ROSTER, null)
export const loadQueue = () => read<Punch[]>(QUEUE, [])
/** Punches the server refused as malformed. Kept, never sent again, so one cannot block the rest. */
export const loadRejected = () => read<Punch[]>(REJECTED, [])
export const queuePunch = (punch: Punch) => write(QUEUE, [...loadQueue(), punch])

// Queued punches stay: they are recorded working time, sent after re-pairing.
export function forgetDevice() {
  localStorage.removeItem(DEVICE)
  localStorage.removeItem(ROSTER)
}

/** True when the server was not reached, so working offline is the right answer. */
export const isOffline = (err: any) => !err?.response || err.response.status >= 500

const headers = () => ({ 'X-Device-Token': loadDevice()?.device_token ?? '' })

export async function kioskPost(path: string, body: object) {
  return (await kioskApi.post(path, body, { headers: headers() })).data
}

export async function refreshRoster() {
  const res = await kioskApi.get('/kiosk/roster/', { headers: headers() })
  write(ROSTER, res.data)
}

let sending: Promise<PunchResult[]> = Promise.resolve([])

async function send(punches: Punch[]): Promise<PunchResult[]> {
  const data = await kioskPost('/kiosk/sync/', { sent_at: new Date().toISOString(), punches })
  return data.results
}

/** A batch the server calls invalid: send one by one so only the bad punches are set aside. */
async function sendIndividually(punches: Punch[]): Promise<PunchResult[]> {
  const results: PunchResult[] = []
  for (const punch of punches) {
    try {
      results.push(...(await send([punch])))
    } catch (err: any) {
      if (err?.response?.status !== 400) throw err
      write(REJECTED, [...loadRejected(), punch])
      results.push({ client_id: punch.client_id, status: 'CONFLICT', message: 'Vom Server abgelehnt', at: punch.at })
    }
  }
  return results
}

/** Sends the queue; resolves with the server's answers. Calls run one after another. */
export function flushQueue(): Promise<PunchResult[]> {
  const next = sending.catch(() => []).then(async () => {
    const punches = loadQueue().slice(0, 200)
    if (!punches.length) return []
    let results: PunchResult[]
    try {
      results = await send(punches)
    } catch (err: any) {
      if (err?.response?.status !== 400) throw err
      results = await sendIndividually(punches)
    }
    const answered = new Set(results.map((r) => r.client_id))
    write(QUEUE, loadQueue().filter((p) => !answered.has(p.client_id)))
    return results
  })
  sending = next
  return next
}

/** Since when someone is clocked in, counting punches the server has not seen yet. */
export function clockedInAt(employeeId: number, known: string | null) {
  return loadQueue()
    .filter((p) => p.employee_id === employeeId)
    .reduce((since, p) => (p.action === 'IN' ? p.at : null), known)
}

const fromBase64 = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0))

export async function pinVerifier(pin: string, kdf: Roster['kdf']) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(kdf.salt), iterations: kdf.iterations },
    key,
    256,
  )
  return btoa(String.fromCharCode(...new Uint8Array(bits)))
}

export async function findByPin(pin: string): Promise<RosterEntry | null> {
  const roster = loadRoster()
  if (!roster) return null
  const verifier = await pinVerifier(pin, roster.kdf)
  return roster.employees.find((e) => e.verifier === verifier) ?? null
}
