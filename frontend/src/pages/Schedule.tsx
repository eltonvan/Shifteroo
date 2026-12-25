import { useMemo, useState, type DragEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { fetchAll, formatApiErrors } from '../services/api'
import RuleWarnings from '../components/RuleWarnings'
import { useEmployees, useLocations, type Employee } from '../services/lists'
import { useAuth } from '../contexts/AuthContext'
import { addDays, dayKey, isoWeek, span, startOfWeek, timeKey } from '../utils/dates'

interface Shift {
  id: number
  employee: number
  location: number
  start_time: string
  end_time: string
  break_minutes: number
  status: 'DRAFT' | 'PUBLISHED'
}

interface Editor {
  id: number | null
  employee: number
  location: number
  day: string
  from: string
  to: string
  break_minutes: number
  status: Shift['status']
}

type Changes = Partial<Omit<Shift, 'id'>>

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

const fullName = (e: Employee) => `${e.user.first_name} ${e.user.last_name}`.trim() || e.user.username
const hoursOf = (s: Shift) =>
  (new Date(s.end_time).getTime() - new Date(s.start_time).getTime()) / 3600000 - s.break_minutes / 60
const euro = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })

/** Colour by time of day, so early and closing shifts stand out. */
function shiftColor(s: Shift) {
  const start = new Date(s.start_time).getHours()
  const end = new Date(s.end_time)
  const closing = end.getHours() >= 20 || dayKey(end) !== dayKey(new Date(s.start_time))
  // Pop Pink for closing, Luminous Blue for early, Clay for midday.
  const color = closing ? '#B02468' : start < 11 ? '#2148C8' : '#9C4A2F'
  return s.status === 'PUBLISHED'
    ? { backgroundColor: color, borderColor: color, color: '#fff' }
    : { backgroundColor: `${color}14`, borderColor: color, color, borderStyle: 'dashed' }
}

export default function Schedule() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const role = user?.membership?.role
  const canEdit = role === 'OWNER' || role === 'SUPERVISOR'
  const showWages = role === 'OWNER'

  const [monday, setMonday] = useState(() => startOfWeek(new Date()))
  const [locationFilter, setLocationFilter] = useState('')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [dropTarget, setDropTarget] = useState('')
  // A moved published shift waits here until the manager says whether staff should see it.
  const [pendingMove, setPendingMove] = useState<{ id: number; changes: Changes; name: string } | null>(null)
  const [error, setError] = useState('')
  const [editorError, setEditorError] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const showWarnings = (res: { data?: { warnings?: string[] } } | undefined) => setWarnings(res?.data?.warnings ?? [])

  const days = useMemo(() => DAYS.map((_, i) => addDays(monday, i)), [monday])
  const window_ = { start: monday.toISOString(), end: addDays(monday, 7).toISOString() }
  const shiftKey = ['shifts', 'week', window_.start]

  const { data: employees = [], isLoading } = useEmployees()
  const { data: shifts = [] } = useQuery({
    queryKey: shiftKey,
    queryFn: () => fetchAll<Shift>('/shifts/', { start_time__gte: window_.start, start_time__lt: window_.end }),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['shifts'] })

  // Moving a block updates the screen at once and rolls back if the server refuses.
  const move = useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: Changes }) => api.patch(`/shifts/${id}/`, changes),
    onMutate: async ({ id, changes }) => {
      setError('')
      await queryClient.cancelQueries({ queryKey: shiftKey })
      const previous = queryClient.getQueryData<Shift[]>(shiftKey)
      queryClient.setQueryData<Shift[]>(shiftKey, (rows = []) =>
        rows.map((s) => (s.id === id ? { ...s, ...changes } : s)))
      return { previous }
    },
    onSuccess: showWarnings,
    onError: (err, _vars, context) => {
      queryClient.setQueryData(shiftKey, context?.previous)
      setError(formatApiErrors(err, 'Schicht konnte nicht verschoben werden').join(' · '))
    },
    onSettled: refresh,
  })

  const copy = useMutation({
    mutationFn: (shift: Changes) => api.post('/shifts/', shift),
    onSuccess: (res) => { showWarnings(res); refresh() },
    onError: (err) => setError(formatApiErrors(err, 'Schicht konnte nicht kopiert werden').join(' · ')),
  })

  const save = useMutation({
    mutationFn: async (form: Editor) => {
      const employee = employees.find((e) => e.id === form.employee)!
      const { start, end } = span(form.day, form.from, form.to)
      const body = {
        employee: employee.id,
        location: form.location,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        break_minutes: form.break_minutes,
        status: form.status,
      }
      return form.id ? api.patch(`/shifts/${form.id}/`, body) : api.post('/shifts/', body)
    },
    onSuccess: (res) => { setEditor(null); showWarnings(res); refresh() },
    onError: (err) => setEditorError(formatApiErrors(err).join(' · ')),
  })

  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/shifts/${id}/`),
    onSuccess: () => { setEditor(null); refresh() },
    onError: (err) => setEditorError(formatApiErrors(err, 'Löschen fehlgeschlagen').join(' · ')),
  })

  const publish = useMutation({
    mutationFn: () => api.post('/shifts/publish/', window_, {
      params: locationFilter ? { location: locationFilter } : undefined,
    }),
    onSuccess: refresh,
    onError: (err) => setError(formatApiErrors(err, 'Veröffentlichen fehlgeschlagen').join(' · ')),
  })

  const { data: allLocations = [] } = useLocations()
  const locations = allLocations.map((l) => [l.id, l.name] as const)
  const visibleShifts = shifts.filter((s) => !locationFilter || s.location === Number(locationFilter))
  const rows = employees.filter((e) => {
    const hasShift = visibleShifts.some((s) => s.employee === e.id)
    if (locationFilter && e.location !== Number(locationFilter)) return hasShift
    return e.is_active || hasShift
  })
  const drafts = visibleShifts.filter((s) => s.status === 'DRAFT').length
  const wageOf = (s: Shift) => Number(employees.find((e) => e.id === s.employee)?.hourly_wage ?? 0) * hoursOf(s)
  const cellShifts = (employeeId: number, day: Date) =>
    visibleShifts
      .filter((s) => s.employee === employeeId && dayKey(new Date(s.start_time)) === dayKey(day))
      .sort((a, b) => a.start_time.localeCompare(b.start_time))

  function handleDrop(event: DragEvent, employee: Employee, day: Date) {
    event.preventDefault()
    setDropTarget('')
    const shift = shifts.find((s) => s.id === Number(event.dataTransfer.getData('text/plain')))
    if (!shift) return
    const oldStart = new Date(shift.start_time)
    const start = span(dayKey(day), timeKey(oldStart), timeKey(oldStart)).start
    const end = new Date(start.getTime() + new Date(shift.end_time).getTime() - oldStart.getTime())
    const changes: Changes = {
      employee: employee.id,
      location: shift.employee === employee.id ? shift.location : employee.location,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
    }
    if (event.altKey) {
      setError('')
      copy.mutate({ ...changes, break_minutes: shift.break_minutes, status: 'DRAFT' })
    } else if (shift.employee !== employee.id || dayKey(oldStart) !== dayKey(day)) {
      if (shift.status === 'PUBLISHED') setPendingMove({ id: shift.id, changes, name: fullName(employee) })
      else move.mutate({ id: shift.id, changes })
    }
  }

  function confirmMove(status?: Shift['status']) {
    const { id, changes } = pendingMove!
    setPendingMove(null)
    move.mutate({ id, changes: status ? { ...changes, status } : changes })
  }

  const homeOf = (employeeId: number) => employees.find((e) => e.id === employeeId)!.location

  function openEditor(employeeId: number, day: Date, shift?: Shift) {
    setEditorError('')
    setEditor(shift
      ? {
          id: shift.id, employee: shift.employee, location: shift.location, day: dayKey(new Date(shift.start_time)),
          from: timeKey(new Date(shift.start_time)), to: timeKey(new Date(shift.end_time)),
          break_minutes: shift.break_minutes, status: shift.status,
        }
      : { id: null, employee: employeeId, location: homeOf(employeeId), day: dayKey(day), from: '09:00', to: '17:00', break_minutes: 30, status: 'DRAFT' })
  }

  const field = 'w-full border border-hairline rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none'
  const navButton = 'px-3 py-1.5 border border-hairline bg-white rounded-lg text-sm hover:bg-wash'

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-ink">Dienstplan</h1>
        <div className="flex items-center gap-2 flex-wrap">
          <button className={navButton} onClick={() => setMonday(startOfWeek(new Date()))}>Heute</button>
          <button className={navButton} aria-label="Vorherige Woche" onClick={() => setMonday(addDays(monday, -7))}>‹</button>
          <span className="text-sm font-medium text-body min-w-[220px] text-center">
            KW {isoWeek(monday)} · {monday.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })} –{' '}
            {days[6].toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
          <button className={navButton} aria-label="Nächste Woche" onClick={() => setMonday(addDays(monday, 7))}>›</button>
          {locations.length > 1 && (
            <select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)} className={navButton}>
              <option value="">Alle Standorte</option>
              {locations.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          )}
          {canEdit && (
            <button onClick={() => publish.mutate()} disabled={!drafts || publish.isPending}
              className="px-4 py-1.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink disabled:opacity-40">
              Veröffentlichen ({drafts})
            </button>
          )}
        </div>
      </div>

      {canEdit && (
        <p className="text-xs text-muted mb-3">
          Schicht ziehen zum Verschieben (mit Alt/⌥ kopieren), anklicken zum Bearbeiten. Gestrichelt = Entwurf.
        </p>
      )}
      {error && <p role="alert" className="text-red-700 text-sm bg-red-50 p-2 rounded-lg mb-3">{error}</p>}
      <RuleWarnings warnings={warnings} onClose={() => setWarnings([])} />

      <div className="bg-white rounded-xl border border-hairline overflow-x-auto">
        <table className="w-full text-sm border-collapse table-fixed min-w-[1040px]">
          <thead>
            <tr className="border-b border-hairline">
              <th className="text-left px-3 py-3 font-medium text-muted w-52 sticky left-0 bg-white z-10">
                Team ({rows.length})
              </th>
              {days.map((day, i) => (
                <th key={i} className={`px-2 py-3 font-medium border-l border-hairline ${dayKey(day) === dayKey(new Date()) ? 'bg-wash text-ink' : 'text-muted'}`}>
                  {DAYS[i]}, {day.getDate()}.
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((employee) => {
              const own = shifts.filter((s) => s.employee === employee.id)
              const hours = own.reduce((sum, s) => sum + hoursOf(s), 0)
              return (
                <tr key={employee.id} className="border-b border-hairline">
                  <td className="px-3 py-2 sticky left-0 bg-white z-10 align-top">
                    <div className="font-medium text-ink truncate">{fullName(employee)}</div>
                    <div className={`text-xs ${hours > employee.max_hours_per_week ? 'text-red-600 font-semibold' : 'text-muted'}`}>
                      {hours.toFixed(1)} / {employee.max_hours_per_week} Std.
                      {showWages && ` · ${euro(hours * Number(employee.hourly_wage ?? 0))}`}
                    </div>
                  </td>
                  {days.map((day) => {
                    const key = `${employee.id}_${dayKey(day)}`
                    return (
                      <td key={key}
                        data-testid={`cell-${key}`}
                        className={`group border-l border-hairline align-top p-1 ${dropTarget === key ? 'bg-wash ring-2 ring-inset ring-terracotta' : ''}`}
                        onDragOver={canEdit ? (e) => { e.preventDefault(); setDropTarget(key) } : undefined}
                        onDragLeave={canEdit ? () => setDropTarget((current) => (current === key ? '' : current)) : undefined}
                        onDrop={canEdit ? (e) => handleDrop(e, employee, day) : undefined}
                      >
                        <div className="flex flex-col gap-1 min-h-[52px]">
                          {cellShifts(employee.id, day).map((s) => (
                            <button key={s.id} type="button"
                              draggable={canEdit}
                              onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(s.id)); e.dataTransfer.effectAllowed = 'copyMove' }}
                              onDragEnd={() => setDropTarget('')}
                              onClick={() => canEdit && openEditor(employee.id, day, s)}
                              style={shiftColor(s)}
                              className={`w-full text-left rounded-lg border px-2 py-1.5 text-xs ${canEdit ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
                            >
                              <div className="font-semibold">
                                {dayKey(new Date(s.end_time)) !== dayKey(new Date(s.start_time)) && '☾ '}
                                {timeKey(new Date(s.start_time))}–{timeKey(new Date(s.end_time))}
                              </div>
                              <div className="opacity-80">{hoursOf(s).toFixed(1)} Std.</div>
                              {s.location !== employee.location && <div className="font-semibold">{locations.find(([id]) => id === s.location)?.[1]}</div>}
                            </button>
                          ))}
                          {canEdit && (
                            <button type="button" aria-label={`Schicht für ${fullName(employee)} am ${dayKey(day)} hinzufügen`}
                              onClick={() => openEditor(employee.id, day)}
                              className="w-full rounded-lg py-1 text-muted opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-wash">
                              +
                            </button>
                          )}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="bg-parchment text-xs text-muted">
              <td className="px-3 py-2 sticky left-0 bg-parchment z-10">
                <div className="font-medium text-body">Summe</div>
                <div>
                  {visibleShifts.reduce((sum, s) => sum + hoursOf(s), 0).toFixed(1)} Std.
                  {showWages && ` · ${euro(visibleShifts.reduce((sum, s) => sum + wageOf(s), 0))}`}
                </div>
              </td>
              {days.map((day) => {
                const today = visibleShifts.filter((s) => dayKey(new Date(s.start_time)) === dayKey(day))
                return (
                  <td key={dayKey(day)} className="px-2 py-2 border-l border-hairline text-center">
                    <div>{new Set(today.map((s) => s.employee)).size} Pers. · {today.reduce((sum, s) => sum + hoursOf(s), 0).toFixed(1)} Std.</div>
                    {showWages && <div>{euro(today.reduce((sum, s) => sum + wageOf(s), 0))}</div>}
                  </td>
                )
              })}
            </tr>
          </tfoot>
        </table>
        {isLoading && <p className="p-6 text-center text-muted">Lade...</p>}
      </div>

      {pendingMove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setPendingMove(null)}>
          <div role="dialog" aria-label="Änderung veröffentlichen?" className="bg-white rounded-2xl shadow-cardHover w-full max-w-sm p-6 mx-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg">Änderung veröffentlichen?</h3>
            <p className="text-sm text-body">
              Diese Schicht war schon veröffentlicht. Neu: {pendingMove.name}, {new Date(pendingMove.changes.start_time as string).toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit' })}.
            </p>
            <button type="button" onClick={() => confirmMove()} className="w-full px-4 py-2 text-sm bg-accent text-white rounded-lg hover:bg-ink">Verschieben und veröffentlichen</button>
            <button type="button" onClick={() => confirmMove('DRAFT')} className="w-full px-4 py-2 text-sm border border-hairline rounded-lg hover:bg-wash">Als Entwurf speichern (bis dahin fürs Team unsichtbar)</button>
            <button type="button" onClick={() => setPendingMove(null)} className="w-full px-4 py-2 text-sm text-muted">Abbrechen</button>
          </div>
        </div>
      )}

      {editor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setEditor(null)}>
          <form className="bg-white rounded-2xl shadow-cardHover w-full max-w-sm p-6 mx-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); setEditorError(''); save.mutate(editor) }}>
            <h3 className="font-bold text-lg">{editor.id ? 'Schicht bearbeiten' : 'Schicht hinzufügen'}</h3>
            <label className="block text-xs font-medium text-body">Mitarbeiter
              <select className={field} value={editor.employee} onChange={(e) => setEditor({ ...editor, employee: Number(e.target.value), location: homeOf(Number(e.target.value)) })}>
                {employees.filter((e) => e.is_active || e.id === editor.employee).map((e) => (
                  <option key={e.id} value={e.id}>{fullName(e)}</option>
                ))}
              </select>
            </label>
            {locations.length > 1 && (
              <label className="block text-xs font-medium text-body">Standort
                <select className={field} value={editor.location} onChange={(e) => setEditor({ ...editor, location: Number(e.target.value) })}>
                  {locations.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            <label className="block text-xs font-medium text-body">Datum
              <input type="date" required className={field} value={editor.day} onChange={(e) => setEditor({ ...editor, day: e.target.value })} />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block text-xs font-medium text-body">Start
                <input type="time" required className={field} value={editor.from} onChange={(e) => setEditor({ ...editor, from: e.target.value })} />
              </label>
              <label className="block text-xs font-medium text-body">Ende
                <input type="time" required className={field} value={editor.to} onChange={(e) => setEditor({ ...editor, to: e.target.value })} />
              </label>
              <label className="block text-xs font-medium text-body">Pause (Min.)
                <input type="number" min={0} className={field} value={editor.break_minutes} onChange={(e) => setEditor({ ...editor, break_minutes: Number(e.target.value) })} />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm text-body">
              <input type="checkbox" checked={editor.status === 'PUBLISHED'}
                onChange={(e) => setEditor({ ...editor, status: e.target.checked ? 'PUBLISHED' : 'DRAFT' })} />
              Veröffentlicht (für das Team sichtbar)
            </label>
            {editorError && <p role="alert" className="text-red-700 text-xs bg-red-50 p-2 rounded">{editorError}</p>}
            <div className="flex items-center gap-2 pt-1">
              {editor.id && (
                <button type="button" className="text-sm text-red-600 hover:text-red-800"
                  onClick={() => { if (confirm('Schicht löschen?')) remove.mutate(editor.id!) }}>Löschen</button>
              )}
              <button type="button" onClick={() => setEditor(null)} className="ml-auto px-4 py-2 text-sm text-body hover:bg-wash rounded-lg">Abbrechen</button>
              <button type="submit" disabled={save.isPending} className="px-4 py-2 text-sm bg-accent text-white rounded-lg hover:bg-ink disabled:opacity-50">Speichern</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
