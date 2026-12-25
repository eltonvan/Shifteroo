import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { dayKey } from '../utils/dates'
import api, { fetchAll, unwrapResults } from '../services/api'

interface TimeEntry {
  id: number
  employee: number
  employee_name: string
  clock_in: string
  clock_out: string | null
  break_minutes: number
  status: string
}

interface Shift {
  id: number
  employee: number
  employee_name: string
  start_time: string
  end_time: string
  break_minutes: number
  status: string
}

interface AuditLog {
  id: number
  action: string
  changed_by_name: string
  timestamp: string
}

const fetchAuditLogs = async (): Promise<AuditLog[]> => {
  const res = await api.get('/auditlogs/')
  return unwrapResults<AuditLog>(res.data)
}

const SHIFT_STATUS: Record<string, string> = { DRAFT: 'Entwurf', PUBLISHED: 'Veröffentlicht' }
const ENTRY_STATUS: Record<string, string> = { PENDING: 'Offen', APPROVED: 'Freigegeben', FLAGGED: 'Auffällig' }
const LOG_ACTION: Record<string, string> = { CREATE: 'Angelegt', UPDATE: 'Geändert', DELETE: 'Gelöscht' }

/** Midnight to midnight of the current day, read when asked: a page left open overnight stays right. */
function dayBounds() {
  const now = new Date()
  return {
    key: dayKey(now),
    start: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(),
    end: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString(),
  }
}

// The server counts, so the numbers are right however many entries exist.
// A finished entry is one with a clock-out; the filter excludes entries still running.
const FINISHED = { clock_out__gte: '2000-01-01T00:00:00Z' }

async function fetchToReview(status: 'PENDING' | 'FLAGGED') {
  // Flagged entries may be unfinished (a forgotten clock-out); a pending one is only reviewable once finished.
  const res = await api.get('/timeentries/', { params: { status, is_void: false, ...(status === 'PENDING' ? FINISHED : {}) } })
  return { count: res.data.count as number, rows: unwrapResults<TimeEntry>(res.data) }
}

function hoursDiff(start: string, end: string | null, breakMin: number): number {
  if (!end) return 0
  return (new Date(end).getTime() - new Date(start).getTime()) / 3600000 - breakMin / 60
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
}

// The entry's own week, so it is on screen when the timesheet opens.
const reviewLink = (clockIn: string) => `/timesheets?open=1&from=${dayKey(new Date(clockIn))}`

export default function Dashboard() {
  const role = useAuth().user?.membership?.role
  const canManage = role === 'OWNER' || role === 'SUPERVISOR'
  const today = dayBounds()

  const { data: todayEntries = [] } = useQuery({
    queryKey: ['timeentries', 'today', today.key],
    queryFn: () => fetchAll<TimeEntry>('/timeentries/', { clock_in__gte: today.start, clock_in__lt: today.end, is_void: 'false' }),
  })
  const { data: shifts = [] } = useQuery({
    queryKey: ['shifts', 'today', today.key],
    queryFn: () => fetchAll<Shift>('/shifts/', { start_time__gte: today.start, start_time__lt: today.end }),
  })
  const { data: flaggedList } = useQuery({ queryKey: ['timeentries', 'review', 'FLAGGED'], queryFn: () => fetchToReview('FLAGGED') })
  const { data: pendingList } = useQuery({ queryKey: ['timeentries', 'review', 'PENDING'], queryFn: () => fetchToReview('PENDING') })
  // Only managers may read the log.
  const { data: logs = [] } = useQuery({ queryKey: ['auditlogs'], queryFn: fetchAuditLogs, enabled: canManage })

  const dateStr = new Date().toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
  const upcomingShifts = shifts.filter((s) => Date.parse(s.end_time) >= Date.now())
  const completedShifts = shifts.filter((s) => Date.parse(s.end_time) < Date.now())
  const flagged = flaggedList?.rows ?? []
  const needsReview = pendingList?.rows ?? []
  const flaggedCount = flaggedList?.count ?? 0
  const pendingCount = pendingList?.count ?? 0

  const totalHours = todayEntries.reduce((s, e) => s + hoursDiff(e.clock_in, e.clock_out, e.break_minutes), 0)
  const totalBreakMinutes = todayEntries.reduce((s, e) => s + e.break_minutes, 0)

  const nameStr = (e: TimeEntry | Shift) => e.employee_name?.trim() || '—'

  const initial = (name: string) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?'

  return (
    <div>
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-800">Übersicht</h1>
            <p className="text-stone-500">{dateStr}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="text-center p-3 bg-paper rounded-lg min-w-[100px]">
              <p className="text-xs text-stone-500">Stunden heute</p>
              <p className="text-xl font-bold text-stone-800">{totalHours.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</p>
            </div>
            <div className="text-center p-3 bg-paper rounded-lg min-w-[100px]">
              <p className="text-xs text-stone-500">Pausen (Min.)</p>
              <p className="text-xl font-bold text-stone-800">{totalBreakMinutes}</p>
            </div>
            <div className="text-center p-3 bg-purple-50 rounded-lg min-w-[100px]">
              <p className="text-xs text-stone-500">Buchungen</p>
              <p className="text-xl font-bold text-stone-800">{todayEntries.length}</p>
            </div>
            <div className="text-center p-3 bg-orange-50 rounded-lg min-w-[100px]">
              <p className="text-xs text-stone-500">Auffällig</p>
              <p className="text-xl font-bold text-red-600">{flaggedCount}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex gap-2">
            <span className="px-4 py-2 bg-wash text-accent rounded-lg text-sm font-medium">
              Jetzt & später ({upcomingShifts.length})
            </span>
            <span className="px-4 py-2 text-stone-500 rounded-lg text-sm">
              Beendet ({completedShifts.length})
            </span>
          </div>
        </div>

        <div className="flex gap-3 mt-4">
          <Link to="/schedules" className="px-5 py-2.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink transition-colors">
            {canManage ? 'Dienstplan bearbeiten' : 'Mein Dienstplan'}
          </Link>
          <Link to={canManage ? '/kiosk/pairing' : '/app'} className="px-5 py-2.5 border border-stone-300 text-stone-700 rounded-lg text-sm font-medium hover:bg-stone-50 transition-colors">
            {canManage ? 'Stempeluhr einrichten' : 'Zur Stempeluhr'}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-bold mb-4">Schichten heute</h2>
            {shifts.length === 0 ? (
              <p className="text-stone-400 text-sm">Heute sind keine Schichten geplant.</p>
            ) : (
              <div className="space-y-1">
                {shifts.map((shift) => (
                  <div key={shift.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-stone-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="bg-stone-100 rounded-full w-8 h-8 flex items-center justify-center text-xs font-bold text-stone-600">
                        {initial(nameStr(shift))}
                      </div>
                      <div>
                        <p className="font-medium text-sm text-stone-800">{nameStr(shift)}</p>
                        <p className="text-xs text-stone-400">{formatTime(shift.start_time)} – {formatTime(shift.end_time)}</p>
                      </div>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      shift.status === 'DRAFT' ? 'bg-stone-100 text-stone-600' : 'bg-wash text-accent'
                    }`}>
                      {SHIFT_STATUS[shift.status] ?? shift.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-bold mb-4">Zeiten heute</h2>
            {todayEntries.length === 0 ? (
              <p className="text-stone-400 text-sm">Heute hat noch niemand gestempelt.</p>
            ) : (
              <div className="space-y-1">
                {todayEntries.slice(0, 10).map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-stone-50 transition-colors">
                    <div>
                      <p className="font-medium text-sm text-stone-800">{nameStr(entry)}</p>
                      <p className="text-xs text-stone-400">
                        {formatTime(entry.clock_in)} – {entry.clock_out ? formatTime(entry.clock_out) : 'läuft'}
                        {entry.break_minutes > 0 && ` • ${entry.break_minutes} Min. Pause`}
                      </p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      entry.status === 'APPROVED' ? 'bg-wash text-accent' :
                      entry.status === 'FLAGGED' ? 'bg-red-100 text-red-700' :
                      'bg-yellow-100 text-yellow-700'
                    }`}>
                      {ENTRY_STATUS[entry.status] ?? entry.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-bold mb-4">Zu prüfen</h2>
            {flaggedCount === 0 && pendingCount === 0 ? (
              <p className="text-stone-400 text-sm">Alles geprüft.</p>
            ) : (
              <div className="space-y-2">
                {flagged.slice(0, 5).map((entry) => (
                  <Link key={entry.id} to={reviewLink(entry.clock_in)} className="flex items-start gap-3 p-2 rounded-lg hover:bg-stone-50 transition-colors">
                    <div className="bg-red-100 text-red-700 rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mt-0.5 shrink-0">!</div>
                    <div>
                      <p className="font-medium text-sm text-stone-800">{nameStr(entry)}</p>
                      <p className="text-xs text-stone-400">Auffällige Buchung</p>
                    </div>
                  </Link>
                ))}
                {needsReview.slice(0, 5).map((entry) => (
                  <Link key={entry.id} to={reviewLink(entry.clock_in)} className="flex items-start gap-3 p-2 rounded-lg hover:bg-stone-50 transition-colors">
                    <div className="bg-yellow-100 text-yellow-700 rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mt-0.5 shrink-0">?</div>
                    <div>
                      <p className="font-medium text-sm text-stone-800">{nameStr(entry)}</p>
                      <p className="text-xs text-stone-400">Wartet auf Freigabe</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
            <Link to="/timesheets?open=1" className="mt-3 inline-block text-accent text-sm font-medium hover:underline">
              Alle ansehen ({flaggedCount + pendingCount})
            </Link>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-bold mb-4">Letzte Änderungen</h2>
            {logs.length === 0 ? (
              <p className="text-stone-400 text-sm">Noch keine Änderungen.</p>
            ) : (
              <div className="space-y-2">
                {logs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-stone-50 transition-colors">
                    <div className={`rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mt-0.5 shrink-0 ${
                      log.action === 'CREATE' ? 'bg-wash text-accent' :
                      log.action === 'UPDATE' ? 'bg-wash text-accent' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {log.action === 'CREATE' ? '+' : log.action === 'UPDATE' ? '~' : '✕'}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-stone-800">{log.changed_by_name || 'Stempeluhr'}</p>
                      <p className="text-xs text-stone-400">{LOG_ACTION[log.action] ?? log.action} • {new Date(log.timestamp).toLocaleString('de-DE')}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
