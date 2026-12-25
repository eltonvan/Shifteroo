// The staff's phone view: own shifts, hours and figures, and clocking in by NFC tag.
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import BreakPicker from '../components/BreakPicker'
import ConnectionLost from '../components/ConnectionLost'
import { useAuth } from '../contexts/AuthContext'
import api, { formatApiErrors } from '../services/api'
import { loadDevice } from '../services/kiosk'

interface Overview {
  name: string
  clocked_in_at: string | null
  stats: {
    week_hours: number
    week_planned_hours: number
    month_hours: number
    last_month_hours: number
    minijob: { earned: number; cap: number } | null
  }
  shifts: { id: number; start_time: string; end_time: string; break_minutes: number; location_name: string }[]
  entries: { id: number; clock_in: string; clock_out: string | null; break_minutes: number; status: string }[]
}

interface TapState {
  location_name: string
  on_site: boolean
  clocked_in_at: string | null
}

const time = (value: string) => new Date(value).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const day = (value: string) => new Date(value).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })
const hours = (value: number) => `${value.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Std.`
const euro = (value: number) => value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })

const STATUS: Record<string, string> = { PENDING: 'Offen', APPROVED: 'Bestätigt', FLAGGED: 'Wird geprüft' }
const TABS = [['clock', 'Start'], ['shifts', 'Schichten'], ['hours', 'Stunden']] as const

const Card = ({ children }: { children: ReactNode }) => <section className="bg-white rounded-2xl shadow p-4">{children}</section>

function SignIn() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login(username, password)
    } catch (err) {
      setError(formatApiErrors(err, 'Anmeldung fehlgeschlagen').join(' '))
      setBusy(false)
    }
  }

  const input = 'w-full border border-hairline rounded-xl px-3 py-3'
  return (
    <form onSubmit={submit} className="max-w-sm mx-auto p-4 pt-16 space-y-3">
      <h1 className="flex justify-center"><img src="/logo-horizontal.png" alt="Shifteroo" className="h-12 w-auto" /></h1>
      <input aria-label="Benutzername oder E-Mail" placeholder="Benutzername oder E-Mail" autoCapitalize="none" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} className={input} />
      <input aria-label="Passwort" placeholder="Passwort" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy || !username || !password} className="w-full rounded-xl bg-accent text-white py-3 font-medium disabled:opacity-50">Anmelden</button>
      <p className="text-center text-sm"><Link to="/forgot-password" className="text-muted underline">Passwort vergessen?</Link></p>
    </form>
  )
}

function TapClock({ tag, onDone }: { tag: string; onDone: () => void }) {
  const queryClient = useQueryClient()
  const [breakMinutes, setBreakMinutes] = useState<number | null>(null)
  const key = ['tap', tag]
  const { data, error } = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<TapState>('/tap/', { params: { tag } })).data,
    staleTime: 0,
    retry: false,
  })
  const punch = useMutation({
    mutationFn: async (out: boolean) =>
      (await api.post<TapState>('/tap/', { tag, action: out ? 'OUT' : 'IN', ...(out ? { break_minutes: breakMinutes } : {}) })).data,
    onSuccess: (next) => {
      queryClient.setQueryData(key, next)
      setBreakMinutes(null)
      onDone()
    },
  })

  if (error) return <Card><p role="alert" className="text-red-700">{formatApiErrors(error, 'Keine Verbindung.').join(' ')}</p></Card>
  if (!data) return <Card><p className="text-muted">Tag wird geprüft...</p></Card>

  const out = !!data.clocked_in_at
  return (
    <Card>
      <div className="text-center">
        <p className="text-sm text-muted">{data.location_name}</p>
        <p className="text-lg text-ink">{out ? `Eingestempelt seit ${time(data.clocked_in_at!)}` : 'Nicht eingestempelt'}</p>
        {!data.on_site ? (
          <p className="mt-3 text-terracotta">Zum Stempeln bitte mit dem WLAN im Betrieb verbinden und den Tag erneut antippen.</p>
        ) : (
          <>
            {out && <BreakPicker value={breakMinutes} onChange={setBreakMinutes} clockedInAt={data.clocked_in_at!} />}
            <button
              type="button"
              disabled={punch.isPending || (out && breakMinutes === null)}
              onClick={() => punch.mutate(out)}
              className={`mt-4 w-full h-16 rounded-xl text-white text-xl font-medium disabled:opacity-40 ${out ? 'bg-terracotta' : 'bg-accent'}`}
            >
              {out ? 'Ausstempeln' : 'Einstempeln'}
            </button>
          </>
        )}
        {punch.error && <p role="alert" className="mt-3 text-red-700">{formatApiErrors(punch.error, 'Nicht gebucht.').join(' ')}</p>}
      </div>
    </Card>
  )
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="text-2xl font-serif text-ink">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </Card>
  )
}

export default function MyApp() {
  const { user, token, logout, isLoading } = useAuth()
  const [params] = useSearchParams()
  const tag = params.get('t')
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('clock')
  const queryClient = useQueryClient()
  const overviewKey = ['my-overview', user?.id]
  const { data, error } = useQuery({
    queryKey: overviewKey,
    queryFn: async () => (await api.get<Overview>('/me/overview/')).data,
    enabled: !!user,
  })

  // An installed icon on the paired tablet must open the time clock.
  if (!token && !tag && loadDevice()) return <Navigate to="/kiosk" replace />
  if (isLoading) return <p className="p-6 text-muted">Laden...</p>
  if (!user) return token ? <ConnectionLost /> : <SignIn />

  const stats = data?.stats
  return (
    <div className="max-w-md mx-auto min-h-screen pb-24 p-4 space-y-3">
      <header className="flex items-center justify-between">
        <h1 className="font-serif text-2xl text-ink">{data?.name ?? user.first_name}</h1>
        <button type="button" onClick={logout} className="text-sm text-muted underline">Abmelden</button>
      </header>

      {error && (
        <Card>
          <p role="alert" className="text-red-700">{formatApiErrors(error, 'Keine Verbindung.').join(' ')}</p>
          <Link to="/profile" className="text-accent underline">Zum Profil</Link>
        </Card>
      )}

      {tab === 'clock' && (
        <>
          {tag ? (
            <TapClock tag={tag} onDone={() => queryClient.invalidateQueries({ queryKey: overviewKey })} />
          ) : (
            <Card>
              <p className="text-lg text-ink">{data?.clocked_in_at ? `Eingestempelt seit ${time(data.clocked_in_at)}` : 'Nicht eingestempelt'}</p>
              <p className="text-sm text-muted">Zum Stempeln den NFC-Tag am Eingang antippen oder die PIN am Tablet eingeben.</p>
            </Card>
          )}
          {data && (
            <Card>
              <p className="text-sm text-muted">Nächste Schicht</p>
              {data.shifts[0] ? (
                <p className="text-ink">{day(data.shifts[0].start_time)}, {time(data.shifts[0].start_time)}–{time(data.shifts[0].end_time)} · {data.shifts[0].location_name}</p>
              ) : (
                <p className="text-ink">Keine veröffentlichte Schicht</p>
              )}
            </Card>
          )}
          {stats && (
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Diese Woche" value={hours(stats.week_hours)} hint={`geplant ${hours(stats.week_planned_hours)}`} />
              <Stat label="Dieser Monat" value={hours(stats.month_hours)} hint={`Vormonat ${hours(stats.last_month_hours)}`} />
              {stats.minijob && (
                <div className="col-span-2">
                  <Card>
                    <p className="text-sm text-muted">Minijob-Verdienst diesen Monat (geschätzt, brutto)</p>
                    <p className="text-ink">{euro(stats.minijob.earned)} von {euro(stats.minijob.cap)}</p>
                    <progress aria-label="Minijob-Grenze" max={stats.minijob.cap} value={Math.min(stats.minijob.earned, stats.minijob.cap)} className="w-full h-2 accent-accent" />
                  </Card>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'shifts' && data && (
        data.shifts.length ? data.shifts.map((s) => (
          <Card key={s.id}>
            <p className="font-medium text-ink">{day(s.start_time)}</p>
            <p className="text-body">{time(s.start_time)}–{time(s.end_time)} · Pause {s.break_minutes} Min.</p>
            <p className="text-sm text-muted">{s.location_name}</p>
          </Card>
        )) : <Card><p className="text-muted">Keine kommenden Schichten.</p></Card>
      )}

      {tab === 'hours' && data && (
        data.entries.length ? data.entries.map((e) => (
          <Card key={e.id}>
            <div className="flex justify-between">
              <p className="font-medium text-ink">{day(e.clock_in)}</p>
              <p className="text-sm text-muted">{STATUS[e.status]}</p>
            </div>
            <p className="text-body">{time(e.clock_in)}–{e.clock_out ? time(e.clock_out) : 'läuft'} · Pause {e.break_minutes} Min.</p>
          </Card>
        )) : <Card><p className="text-muted">Noch keine Zeiten.</p></Card>
      )}

      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-hairline">
        <div className="max-w-md mx-auto grid grid-cols-3">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" aria-current={tab === id} onClick={() => setTab(id)} className={`py-4 text-sm font-medium ${tab === id ? 'text-accent' : 'text-muted'}`}>
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
