import { useQuery } from '@tanstack/react-query'
import api from '../services/api'

interface TimeEntry {
  id: number
  employee: { id: number; user: { id: number; first_name: string; last_name: string } }
  clock_in: string
  clock_out: string | null
  break_minutes: number
  status: string
}

interface Shift {
  id: number
  employee: { id: number; user: { first_name: string; last_name: string } }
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

const fetchEntries = async (): Promise<TimeEntry[]> => {
  const res = await api.get('/timeentries/')
  return res.data.results ?? res.data
}

const fetchShifts = async (): Promise<Shift[]> => {
  const res = await api.get('/shifts/')
  return res.data.results ?? res.data
}

const fetchAuditLogs = async (): Promise<AuditLog[]> => {
  const res = await api.get('/auditlogs/')
  return res.data.results ?? res.data
}

function hoursDiff(start: string, end: string | null, breakMin: number): number {
  if (!end) return 0
  return (new Date(end).getTime() - new Date(start).getTime()) / 3600000 - breakMin / 60
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
}

const today = new Date()
const dateStr = today.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString()
const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString()

export default function Dashboard() {
  const { data: entries = [] } = useQuery({ queryKey: ['timeentries'], queryFn: fetchEntries })
  const { data: shifts = [] } = useQuery({ queryKey: ['shifts'], queryFn: fetchShifts })
  const { data: logs = [] } = useQuery({ queryKey: ['auditlogs'], queryFn: fetchAuditLogs })

  const todayEntries = entries.filter(
    (e) => e.clock_in >= todayStart && e.clock_in < todayEnd,
  )

  const upcomingShifts = shifts.filter((s) => s.start_time >= todayStart && s.start_time < todayEnd)
  const completedShifts = shifts.filter((s) => s.end_time < todayStart)
  const flagged = entries.filter((e) => e.status === 'FLAGGED')
  const needsReview = entries.filter((e) => e.status === 'PENDING')

  const totalHours = todayEntries.reduce((s, e) => s + hoursDiff(e.clock_in, e.clock_out, e.break_minutes), 0)
  const totalPaidMinutes = todayEntries.reduce((s, e) => s + e.break_minutes, 0)

  const nameStr = (e: TimeEntry | Shift) => {
    const emp = 'employee' in e ? e.employee : null
    return emp ? `${emp.user.first_name} ${emp.user.last_name}`.trim() : '—'
  }

  const initial = (name: string) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?'

  return (
    <div>
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
            <p className="text-gray-500">{dateStr}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="text-center p-3 bg-green-50 rounded-lg min-w-[100px]">
              <p className="text-xs text-gray-500">Paid Hours</p>
              <p className="text-xl font-bold text-gray-800">{totalHours.toFixed(1)}</p>
            </div>
            <div className="text-center p-3 bg-green-50 rounded-lg min-w-[100px]">
              <p className="text-xs text-gray-500">Break Min</p>
              <p className="text-xl font-bold text-gray-800">{totalPaidMinutes}</p>
            </div>
            <div className="text-center p-3 bg-purple-50 rounded-lg min-w-[100px]">
              <p className="text-xs text-gray-500">Entries</p>
              <p className="text-xl font-bold text-gray-800">{todayEntries.length}</p>
            </div>
            <div className="text-center p-3 bg-orange-50 rounded-lg min-w-[100px]">
              <p className="text-xs text-gray-500">Flagged</p>
              <p className="text-xl font-bold text-red-600">{flagged.length}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div className="flex gap-2">
            <span className="px-4 py-2 bg-green-100 text-green-600 rounded-lg text-sm font-medium">
              Now & Upcoming ({upcomingShifts.length})
            </span>
            <span className="px-4 py-2 text-gray-500 rounded-lg text-sm">
              Completed ({completedShifts.length})
            </span>
          </div>
          <select className="border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none">
            <option>Agenda View</option>
            <option>Week View</option>
            <option>Day View</option>
          </select>
        </div>

        <div className="flex gap-3 mt-4">
          <button className="px-5 py-2.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-900 transition-colors">
            Build a Schedule
          </button>
          <button className="px-5 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">
            Start Tracking Time
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-bold mb-4">Today's Shifts</h2>
            {upcomingShifts.length === 0 ? (
              <p className="text-gray-400 text-sm">No shifts scheduled for today.</p>
            ) : (
              <div className="space-y-1">
                {upcomingShifts.map((shift) => (
                  <div key={shift.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="bg-gray-100 rounded-full w-8 h-8 flex items-center justify-center text-xs font-bold text-gray-600">
                        {initial(nameStr(shift))}
                      </div>
                      <div>
                        <p className="font-medium text-sm text-gray-800">{nameStr(shift)}</p>
                        <p className="text-xs text-gray-400">{formatTime(shift.start_time)} – {formatTime(shift.end_time)}</p>
                      </div>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      shift.status === 'DRAFT' ? 'bg-gray-100 text-gray-600' : 'bg-green-100 text-green-700'
                    }`}>
                      {shift.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-bold mb-4">Today's Time Entries</h2>
            {todayEntries.length === 0 ? (
              <p className="text-gray-400 text-sm">No time entries yet today.</p>
            ) : (
              <div className="space-y-1">
                {todayEntries.slice(0, 10).map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors">
                    <div>
                      <p className="font-medium text-sm text-gray-800">{nameStr(entry)}</p>
                      <p className="text-xs text-gray-400">
                        {formatTime(entry.clock_in)} – {entry.clock_out ? formatTime(entry.clock_out) : 'active'}
                        {entry.break_minutes > 0 && ` • ${entry.break_minutes}m break`}
                      </p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${
                      entry.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                      entry.status === 'FLAGGED' ? 'bg-red-100 text-red-700' :
                      'bg-yellow-100 text-yellow-700'
                    }`}>
                      {entry.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-bold mb-4">Needs Review</h2>
            {flagged.length === 0 && needsReview.length === 0 ? (
              <p className="text-gray-400 text-sm">All caught up!</p>
            ) : (
              <div className="space-y-2">
                {flagged.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors">
                    <div className="bg-red-100 text-red-700 rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mt-0.5 shrink-0">!</div>
                    <div>
                      <p className="font-medium text-sm text-gray-800">{nameStr(entry)}</p>
                      <p className="text-xs text-gray-400">Flagged entry</p>
                    </div>
                  </div>
                ))}
                {needsReview.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors">
                    <div className="bg-yellow-100 text-yellow-700 rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mt-0.5 shrink-0">?</div>
                    <div>
                      <p className="font-medium text-sm text-gray-800">{nameStr(entry)}</p>
                      <p className="text-xs text-gray-400">Pending approval</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <button className="mt-3 text-green-600 text-sm font-medium hover:text-green-900 transition-colors">View All</button>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-bold mb-4">Recent Activity</h2>
            {logs.length === 0 ? (
              <p className="text-gray-400 text-sm">No recent activity.</p>
            ) : (
              <div className="space-y-2">
                {logs.slice(0, 5).map((log) => (
                  <div key={log.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors">
                    <div className={`rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold mt-0.5 shrink-0 ${
                      log.action === 'CREATE' ? 'bg-green-100 text-green-700' :
                      log.action === 'UPDATE' ? 'bg-green-100 text-green-600' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {log.action === 'CREATE' ? '+' : log.action === 'UPDATE' ? '~' : '✕'}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-800">{log.changed_by_name || 'System'}</p>
                      <p className="text-xs text-gray-400">{log.action} • {new Date(log.timestamp).toLocaleString('de-DE')}</p>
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
