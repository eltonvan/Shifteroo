import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { fetchAll, formatApiErrors } from '../services/api'
import RuleWarnings from '../components/RuleWarnings'
import UnmatchedPunches from '../components/UnmatchedPunches'
import { useAuth } from '../contexts/AuthContext'
import { addDays, dayKey, fromKeys, span, timeKey } from '../utils/dates'

interface TimeEntry {
  id: number
  employee: number
  employee_name: string
  clock_in: string
  clock_out: string | null
  break_minutes: number
  status: 'PENDING' | 'APPROVED' | 'FLAGGED'
  is_void: boolean
}

interface Correction {
  id: number
  employee_name: string
  corrected_by_name: string
  corrected_at: string
  reason: string
  changes: Record<string, { old: unknown; new: unknown }>
}

interface Employee {
  id: number
  role: string
  is_active: boolean
  user: { first_name: string; last_name: string; username: string }
}

interface Editor {
  entry: TimeEntry | null
  employee: number
  day: string
  from: string
  to: string
  break_minutes: number
  is_void: boolean
  reason: string
}

const STATUS = {
  PENDING: ['Offen', 'bg-yellow-100 text-yellow-700'],
  APPROVED: ['Freigegeben', 'bg-sage-50 text-sage-700'],
  FLAGGED: ['Markiert', 'bg-red-100 text-red-700'],
} as const

const FIELDS: Record<string, string> = {
  clock_in: 'Kommen', clock_out: 'Gehen', break_minutes: 'Pause', shift: 'Schicht', is_void: 'Ungültig',
}

const workedHours = (e: TimeEntry) =>
  e.clock_out
    ? (new Date(e.clock_out).getTime() - new Date(e.clock_in).getTime()) / 3600000 - e.break_minutes / 60
    : 0

function show(value: unknown) {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'ja' : 'nein'
  if (typeof value === 'string' && value.includes('T')) {
    return new Date(value).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
  }
  return String(value)
}

export default function Timesheets() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const role = user?.membership?.role
  const canManage = role === 'OWNER' || role === 'SUPERVISOR'

  const [tab, setTab] = useState<'entries' | 'corrections'>('entries')
  const [params] = useSearchParams()
  // Arriving from the dashboard's review list: unapproved entries, far enough back to include them.
  const reviewing = params.get('open') === '1'
  const [dateFrom, setDateFrom] = useState(() => params.get('from') || dayKey(addDays(new Date(), reviewing ? -90 : -6)))
  const [dateTo, setDateTo] = useState(() => dayKey(new Date()))
  const [onlyOpen, setOnlyOpen] = useState(reviewing)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [error, setError] = useState('')
  const [editorError, setEditorError] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['timeentries', dateFrom, dateTo],
    enabled: Boolean(dateFrom && dateTo),
    queryFn: () => fetchAll<TimeEntry>('/timeentries/', {
      clock_in__gte: fromKeys(dateFrom, '00:00').toISOString(),
      clock_in__lt: addDays(fromKeys(dateTo, '00:00'), 1).toISOString(),
    }),
  })
  const { data: corrections = [] } = useQuery({
    queryKey: ['time-corrections', dateFrom, dateTo],
    enabled: tab === 'corrections' && Boolean(dateFrom && dateTo),
    // Only the corrections of the entries on screen, not the whole history.
    queryFn: () => fetchAll<Correction>('/time-corrections/', {
      time_entry__clock_in__gte: fromKeys(dateFrom, '00:00').toISOString(),
      time_entry__clock_in__lt: addDays(fromKeys(dateTo, '00:00'), 1).toISOString(),
    }),
  })
  const { data: employees = [] } = useQuery({
    queryKey: ['employees', 'all'],
    enabled: canManage,
    queryFn: () => fetchAll<Employee>('/employees/'),
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['timeentries'] })
    queryClient.invalidateQueries({ queryKey: ['time-corrections'] })
  }

  // Supervisors manage the hours of employees only.
  const manageable = employees.filter((e) => e.is_active && (role === 'OWNER' || e.role === 'EMPLOYEE'))
  const mayEdit = (employeeId: number) =>
    role === 'OWNER' || (role === 'SUPERVISOR' && employees.find((e) => e.id === employeeId)?.role === 'EMPLOYEE')

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: TimeEntry['status'] }) => api.patch(`/timeentries/${id}/`, { status }),
    onMutate: () => setError(''),
    onSuccess: refresh,
    onError: (err) => setError(formatApiErrors(err).join(' · ')),
  })

  const save = useMutation({
    mutationFn: (form: Editor): Promise<{ data?: { warnings?: string[] } }> => {
      const times = form.to ? span(form.day, form.from, form.to) : { start: fromKeys(form.day, form.from), end: null }
      const values = {
        clock_in: times.start.toISOString(),
        clock_out: times.end?.toISOString() ?? null,
        break_minutes: form.break_minutes,
      }
      if (!form.entry) return api.post('/timeentries/', { ...values, employee: form.employee, reason: form.reason })

      // Send only what was actually edited, so untouched times keep their seconds.
      const before = toEditor(form.entry)
      const body: Record<string, unknown> = { reason: form.reason }
      const dayMoved = form.day !== before.day
      if (dayMoved || form.from !== before.from) body.clock_in = values.clock_in
      if (dayMoved || form.from !== before.from || form.to !== before.to) body.clock_out = values.clock_out
      if (form.break_minutes !== before.break_minutes) body.break_minutes = values.break_minutes
      if (form.is_void !== before.is_void) body.is_void = form.is_void
      return api.patch(`/timeentries/${form.entry.id}/`, body)
    },
    onSuccess: (res) => { setEditor(null); setWarnings(res?.data?.warnings ?? []); refresh() },
    onError: (err) => setEditorError(formatApiErrors(err).join(' · ')),
  })

  function toEditor(entry: TimeEntry): Editor {
    const start = new Date(entry.clock_in)
    return {
      entry, employee: entry.employee, day: dayKey(start), from: timeKey(start),
      to: entry.clock_out ? timeKey(new Date(entry.clock_out)) : '',
      break_minutes: entry.break_minutes, is_void: entry.is_void, reason: '',
    }
  }

  const shown = onlyOpen ? entries.filter((e) => !e.is_void && e.status !== 'APPROVED') : entries
  const counted = shown.filter((e) => !e.is_void)
  const field = 'w-full border border-hairline rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none'
  const time = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h1 className="text-2xl font-bold">Stundenzettel</h1>
        {canManage && (
          <button
            onClick={() => {
              setEditorError('')
              setEditor({ entry: null, employee: manageable[0]?.id ?? 0, day: dayKey(new Date()), from: '09:00', to: '17:00', break_minutes: 30, is_void: false, reason: '' })
            }}
            className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink">
            + Zeit nachtragen
          </button>
        )}
      </div>

      <nav className="flex gap-6 border-b border-hairline mb-4">
        {([['entries', 'Zeiten'], ['corrections', 'Korrekturen']] as const).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`py-3 border-b-2 text-sm font-medium ${tab === key ? 'border-accent text-accent' : 'border-transparent text-muted'}`}>
            {label}
          </button>
        ))}
      </nav>

      {error && <p role="alert" className="text-red-700 text-sm bg-red-50 p-2 rounded-lg mb-3">{error}</p>}

      <RuleWarnings warnings={warnings} onClose={() => setWarnings([])} />

      {tab === 'entries' && (
        <>
          {canManage && <UnmatchedPunches />}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <input type="date" aria-label="Von" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="border border-hairline rounded-lg px-3 py-1.5 text-sm" />
            <span className="text-muted">–</span>
            <input type="date" aria-label="Bis" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="border border-hairline rounded-lg px-3 py-1.5 text-sm" />
            <label className="flex items-center gap-2 text-sm text-body ml-3">
              <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
              Nur zu prüfende
            </label>
            <span className="ml-auto text-sm text-muted">
              {counted.length} Einträge · {counted.reduce((sum, e) => sum + workedHours(e), 0).toFixed(1)} Std.
            </span>
          </div>

          <div className="bg-white rounded-xl border border-hairline overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-parchment text-left text-muted">
                  {['Mitarbeiter', 'Datum', 'Kommen', 'Gehen', 'Pause', 'Arbeitszeit', 'Status', ''].map((h, i) => (
                    <th key={i} className="px-4 py-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {shown.map((e) => (
                  <tr key={e.id} className={e.is_void ? 'text-muted line-through' : ''}>
                    <td className="px-4 py-2 font-medium">{e.employee_name || '—'}</td>
                    <td className="px-4 py-2">{new Date(e.clock_in).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })}</td>
                    <td className="px-4 py-2">{time(e.clock_in)}</td>
                    <td className="px-4 py-2">{e.clock_out ? time(e.clock_out) : 'läuft'}</td>
                    <td className="px-4 py-2">{e.break_minutes} Min.</td>
                    <td className="px-4 py-2">{e.clock_out ? `${workedHours(e).toFixed(2)} Std.` : '—'}</td>
                    <td className="px-4 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${e.is_void ? 'bg-stone-100 text-stone-500' : STATUS[e.status][1]}`}>
                        {e.is_void ? 'Ungültig' : STATUS[e.status][0]}
                      </span>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap no-underline">
                      {mayEdit(e.employee) && (
                        <span className="flex gap-3 text-xs font-medium">
                          {!e.is_void && e.clock_out && e.status !== 'APPROVED' && (
                            <button className="text-sage-700" onClick={() => setStatus.mutate({ id: e.id, status: 'APPROVED' })}>Freigeben</button>
                          )}
                          {!e.is_void && e.status !== 'FLAGGED' && (
                            <button className="text-red-600" onClick={() => setStatus.mutate({ id: e.id, status: 'FLAGGED' })}>Markieren</button>
                          )}
                          <button className="text-accent" onClick={() => { setEditorError(''); setEditor(toEditor(e)) }}>Korrigieren</button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!isLoading && shown.length === 0 && <p className="p-8 text-center text-muted">Keine Einträge in diesem Zeitraum.</p>}
            {isLoading && <p className="p-8 text-center text-muted">Lade...</p>}
          </div>
        </>
      )}

      {tab === 'corrections' && (
        <div className="bg-white rounded-xl border border-hairline divide-y divide-hairline">
          {corrections.map((c) => (
            <div key={c.id} className="p-4 text-sm">
              <div className="flex justify-between gap-3 flex-wrap">
                <span className="font-medium">{c.employee_name}</span>
                <span className="text-muted text-xs">
                  {new Date(c.corrected_at).toLocaleString('de-DE')} · {c.corrected_by_name || 'System'}
                </span>
              </div>
              <p className="text-body mt-1">{c.reason}</p>
              <ul className="text-xs text-muted mt-1">
                {Object.entries(c.changes).map(([name, change]) => (
                  <li key={name}>{FIELDS[name] ?? name}: {show(change.old)} → {show(change.new)}</li>
                ))}
              </ul>
            </div>
          ))}
          {corrections.length === 0 && <p className="p-8 text-center text-muted">Noch keine Korrekturen.</p>}
        </div>
      )}

      {editor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setEditor(null)}>
          <form className="bg-white rounded-2xl shadow-cardHover w-full max-w-sm p-6 mx-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); setEditorError(''); save.mutate(editor) }}>
            <h3 className="font-bold text-lg">{editor.entry ? 'Zeit korrigieren' : 'Zeit nachtragen'}</h3>
            {editor.entry ? (
              <p className="text-sm text-muted">{editor.entry.employee_name}</p>
            ) : (
              <label className="block text-xs font-medium text-body">Mitarbeiter
                <select className={field} value={editor.employee} onChange={(e) => setEditor({ ...editor, employee: Number(e.target.value) })}>
                  {manageable.map((m) => (
                    <option key={m.id} value={m.id}>{`${m.user.first_name} ${m.user.last_name}`.trim() || m.user.username}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="block text-xs font-medium text-body">Datum
              <input type="date" required className={field} value={editor.day} onChange={(e) => setEditor({ ...editor, day: e.target.value })} />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block text-xs font-medium text-body">Kommen
                <input type="time" required className={field} value={editor.from} onChange={(e) => setEditor({ ...editor, from: e.target.value })} />
              </label>
              <label className="block text-xs font-medium text-body">Gehen
                <input type="time" className={field} value={editor.to} onChange={(e) => setEditor({ ...editor, to: e.target.value })} />
              </label>
              <label className="block text-xs font-medium text-body">Pause (Min.)
                <input type="number" min={0} className={field} value={editor.break_minutes} onChange={(e) => setEditor({ ...editor, break_minutes: Number(e.target.value) })} />
              </label>
            </div>
            {editor.entry && (
              <label className="flex items-center gap-2 text-sm text-body">
                <input type="checkbox" checked={editor.is_void} onChange={(e) => setEditor({ ...editor, is_void: e.target.checked })} />
                Fehlbuchung (ungültig, bleibt gespeichert)
              </label>
            )}
            <label className="block text-xs font-medium text-body">Grund (Pflicht)
              <textarea required rows={2} className={field} value={editor.reason} onChange={(e) => setEditor({ ...editor, reason: e.target.value })} />
            </label>
            {editorError && <p role="alert" className="text-red-700 text-xs bg-red-50 p-2 rounded">{editorError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditor(null)} className="px-4 py-2 text-sm text-body hover:bg-wash rounded-lg">Abbrechen</button>
              <button type="submit" disabled={save.isPending} className="px-4 py-2 text-sm bg-accent text-white rounded-lg hover:bg-ink disabled:opacity-50">Speichern</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
