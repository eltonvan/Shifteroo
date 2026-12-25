import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import BreakPicker from '../components/BreakPicker'
import { formatApiErrors } from '../services/api'
import {
  clockedInAt, findByPin, flushQueue, forgetDevice, isOffline, kioskApi, kioskPost,
  loadDevice, loadQueue, loadRoster, queuePunch, refreshRoster, saveDevice, type Device,
} from '../services/kiosk'

const IDLE_MS = 30_000
const MESSAGE_MS = 5_000
const SYNC_MS = 60_000
const MAX_WRONG_OFFLINE = 5
const LOCKOUT_MS = 60_000

interface Person {
  employee_id: number
  display_name: string
  clocked_in_at: string | null
}

function errorText(err: any): string {
  if (!err?.response) return 'Keine Verbindung zum Server.'
  if (err.response.status === 429) return 'Zu viele Versuche. Bitte eine Minute warten.'
  return err.response.data?.error ?? formatApiErrors(err, 'Das hat nicht geklappt.').join(' ')
}

const time = (value: string | Date) => new Date(value).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

function duration(from: string, to: Date) {
  const minutes = Math.max(0, Math.floor((to.getTime() - new Date(from).getTime()) / 60_000))
  return `${Math.floor(minutes / 60)} Std. ${minutes % 60} Min.`
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

function PairingForm({ notice, onPaired }: { notice: string; onPaired: (device: Device) => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await kioskApi.post('/kiosk/pair/', { code: code.trim().toUpperCase() })
      onPaired(res.data)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl shadow p-8 w-full max-w-sm text-center">
      <h1 className="font-serif text-2xl text-ink mb-2">Stempeluhr einrichten</h1>
      <p className="text-sm text-muted mb-5">Code aus der Verwaltung unter „Kiosk → Kopplungscodes“ eingeben.</p>
      {notice && <p className="text-sm text-terracotta mb-3">{notice}</p>}
      <input
        aria-label="Kopplungscode"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        maxLength={8}
        autoCapitalize="characters"
        autoComplete="off"
        className="w-full border border-hairline rounded-xl px-4 py-3 text-center text-2xl tracking-widest uppercase"
      />
      {error && <p role="alert" className="text-sm text-red-700 mt-3">{error}</p>}
      <button disabled={!code.trim() || busy} className="mt-4 w-full rounded-xl bg-accent text-white py-3 font-medium disabled:opacity-50">
        {busy ? 'Verbinde...' : 'Verbinden'}
      </button>
    </form>
  )
}

export default function Kiosk() {
  const now = useNow()
  const [device, setDevice] = useState<Device | null>(loadDevice)
  const [notice, setNotice] = useState('')
  const [pin, setPin] = useState('')
  const [person, setPerson] = useState<Person | null>(null)
  const [breakMinutes, setBreakMinutes] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [waiting, setWaiting] = useState(() => loadQueue().length)
  const [online, setOnline] = useState(true)
  const wrong = useRef({ count: 0, until: 0 })

  const reset = useCallback(() => {
    setPin('')
    setPerson(null)
    setBreakMinutes(null)
    setError('')
  }, [])

  const revoked = useCallback(() => {
    forgetDevice()
    setDevice(null)
    setNotice('Dieses Gerät wurde deaktiviert. Bitte neu koppeln.')
    reset()
  }, [reset])

  // Sends what is waiting and fetches the staff list for the next outage.
  const sync = useCallback(async () => {
    try {
      await flushQueue()
      await refreshRoster()
      setOnline(true)
    } catch (err: any) {
      // 403 means the device itself was rejected; a wrong PIN is 401.
      if (err?.response?.status === 403) revoked()
      else if (isOffline(err)) setOnline(false)
    } finally {
      setWaiting(loadQueue().length)
    }
  }, [revoked])

  useEffect(() => {
    if (!device) return
    sync()
    const id = setInterval(sync, SYNC_MS)
    window.addEventListener('online', sync)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', sync)
    }
  }, [device, sync])

  // Nobody's screen stays open for the next person.
  useEffect(() => {
    if (busy || (!person && !pin)) return
    const id = setTimeout(reset, IDLE_MS)
    return () => clearTimeout(id)
  }, [person, pin, breakMinutes, busy, reset])

  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => setMessage(''), MESSAGE_MS)
    return () => clearTimeout(id)
  }, [message])

  const fail = (text: string) => {
    setError(text)
    if (!person) setPin('')
  }

  const identifyOffline = async () => {
    if (Date.now() < wrong.current.until) return fail('Zu viele Versuche. Bitte eine Minute warten.')
    if (!loadRoster()) return fail('Keine Verbindung und noch keine Daten auf dem Tablet.')
    const found = await findByPin(pin)
    if (!found) {
      wrong.current.count += 1
      if (wrong.current.count >= MAX_WRONG_OFFLINE) wrong.current = { count: 0, until: Date.now() + LOCKOUT_MS }
      return fail('Ungültige PIN')
    }
    wrong.current.count = 0
    setPerson({ ...found, clocked_in_at: clockedInAt(found.employee_id, found.clocked_in_at) })
  }

  const identify = async () => {
    setMessage('')
    setError('')
    setBusy(true)
    try {
      await flushQueue()
      const data = await kioskPost('/kiosk/identify/', { pin })
      setOnline(true)
      setPerson({ ...data, clocked_in_at: clockedInAt(data.employee_id, data.clocked_in_at) })
    } catch (err: any) {
      if (err?.response?.status === 403) revoked()
      else if (isOffline(err)) {
        setOnline(false)
        await identifyOffline()
      } else if (err?.response?.status === 429 && loadRoster()) {
        // Somebody guessed too often. The tablet can check PINs itself, so nobody else has to wait.
        await identifyOffline()
      } else fail(errorText(err))
    } finally {
      setWaiting(loadQueue().length)
      setBusy(false)
    }
  }

  const clock = async () => {
    const out = !!person!.clocked_in_at
    const name = person!.display_name
    const punch = {
      client_id: crypto.randomUUID(),
      employee_id: person!.employee_id,
      action: out ? ('OUT' as const) : ('IN' as const),
      at: new Date().toISOString(),
      ...(out ? { break_minutes: breakMinutes! } : {}),
    }
    setBusy(true)
    queuePunch(punch)
    const done = out
      ? `${name}: ausgestempelt um ${time(punch.at)}. Schönen Feierabend!`
      : `${name}: eingestempelt um ${time(punch.at)}. Gute Schicht!`
    try {
      const result = (await flushQueue()).find((r) => r.client_id === punch.client_id)
      setOnline(true)
      reset()
      if (result?.status === 'CONFLICT') setError(`${name}: ${result.message}. Bitte der Leitung Bescheid geben.`)
      else setMessage(done)
    } catch (err: any) {
      reset()
      setMessage(`${done} Offline gespeichert, wird später übertragen.`)
      if (err?.response?.status === 403) revoked()
      else setOnline(false)
    } finally {
      setWaiting(loadQueue().length)
      setBusy(false)
    }
  }

  const press = (digit: string) => {
    setMessage('')
    setError('')
    setPin((p) => (p.length < 6 ? p + digit : p))
  }

  // Lets a keyboard or number pad work as well as touch.
  useEffect(() => {
    if (!device || person) return
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key)
      if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
      if (e.key === 'Enter' && pin.length >= 4 && !busy) {
        e.preventDefault()
        identify()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const pair = (next: Device) => {
    saveDevice(next)
    setNotice('')
    setDevice(next)
  }

  const keyClass = 'h-16 rounded-xl bg-paper border border-hairline text-2xl text-ink active:bg-pill disabled:opacity-50'

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 p-4">
      {!device ? (
        <PairingForm notice={notice} onPaired={pair} />
      ) : (
        <>
          <header className="text-center">
            <p className="text-sm text-muted">{device.company_name} · {device.location_name}</p>
            <p className="font-serif text-6xl leading-tight mt-2 text-ink tabular-nums">{time(now)}</p>
            <p className="text-body">{now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            {(!online || waiting > 0) && (
              <p role="alert" className="mt-2 rounded-full bg-pill px-4 py-1 text-sm text-ink">
                {online ? 'Übertrage' : 'Offline'}
                {waiting > 0 && ` · ${waiting} ${waiting === 1 ? 'Buchung wartet' : 'Buchungen warten'}`}
              </p>
            )}
          </header>

          <main className="bg-white rounded-2xl shadow p-6 w-full max-w-sm text-center">
            {message && <p role="status" className="mb-4 rounded-xl bg-wash p-3 font-medium text-ink">{message}</p>}

            {!person ? (
              <>
                <p className="text-body mb-3">PIN eingeben</p>
                <p aria-label={`${pin.length} Ziffern eingegeben`} className="h-10 text-3xl tracking-[0.5em] text-ink">
                  {'•'.repeat(pin.length)}
                </p>
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button key={d} type="button" disabled={busy} onClick={() => press(d)} className={keyClass}>{d}</button>
                  ))}
                  <button type="button" aria-label="Löschen" disabled={busy} onClick={() => setPin((p) => p.slice(0, -1))} className={keyClass}>⌫</button>
                  <button type="button" disabled={busy} onClick={() => press('0')} className={keyClass}>0</button>
                  <button type="button" disabled={busy || pin.length < 4} onClick={identify} className="h-16 rounded-xl bg-accent text-white font-medium disabled:opacity-40">OK</button>
                </div>
              </>
            ) : (
              <>
                <h1 className="font-serif text-3xl text-ink">{person.display_name}</h1>
                {person.clocked_in_at ? (
                  <>
                    <p className="text-body mt-1">
                      Eingestempelt seit {time(person.clocked_in_at)} · {duration(person.clocked_in_at, now)}
                    </p>
                    <BreakPicker value={breakMinutes} onChange={setBreakMinutes} clockedInAt={person.clocked_in_at} now={now} />
                  </>
                ) : (
                  <p className="text-body mt-1">Nicht eingestempelt</p>
                )}
                <button
                  type="button"
                  disabled={busy || (!!person.clocked_in_at && breakMinutes === null)}
                  onClick={clock}
                  className={`mt-5 w-full h-16 rounded-xl text-white text-xl font-medium disabled:opacity-40 ${person.clocked_in_at ? 'bg-terracotta' : 'bg-accent'}`}
                >
                  {person.clocked_in_at ? 'Ausstempeln' : 'Einstempeln'}
                </button>
                <button type="button" disabled={busy} onClick={reset} className="mt-3 text-muted underline">Abbrechen</button>
              </>
            )}
            {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
          </main>
        </>
      )}
    </div>
  )
}
