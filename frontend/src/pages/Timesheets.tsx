import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../services/api'

interface TimeEntry {
  id: number
  employee: { id: number; user: { id: number; first_name: string; last_name: string } }
  shift: number | null
  clock_in: string
  clock_out: string | null
  break_minutes: number
  status: string
  approved_by: number | null
}

const fetchEntries = async (): Promise<TimeEntry[]> => {
  const res = await api.get('/timeentries/')
  return res.data.results ?? res.data
}

const approveEntry = async (id: number) => {
  const res = await api.patch(`/timeentries/${id}/`, { status: 'APPROVED' })
  return res.data
}

const flagEntry = async (id: number) => {
  const res = await api.patch(`/timeentries/${id}/`, { status: 'FLAGGED' })
  return res.data
}

function hoursDiff(start: string, end: string | null, breakMin: number): string {
  if (!end) return '—'
  const diff = (new Date(end).getTime() - new Date(start).getTime()) / 3600000 - breakMin / 60
  return `${diff.toFixed(1)} hrs`
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
}

export default function Timesheets() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'daily' | 'pay-period'>('daily')
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().slice(0, 10))
  const [filterFlagged, setFilterFlagged] = useState(false)

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['timeentries'],
    queryFn: fetchEntries,
  })

  const approveMut = useMutation({
    mutationFn: approveEntry,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['timeentries'] }),
  })

  const flagMut = useMutation({
    mutationFn: flagEntry,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['timeentries'] }),
  })

  const filtered = filterFlagged
    ? entries.filter((e) => e.status === 'FLAGGED')
    : entries

  const paidBreakSum = entries.reduce((s, e) => s + e.break_minutes, 0)

  const initial = (name: string) =>
    name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) || '?'

  const statusBadge = (s: string) => {
    const colors: Record<string, string> = {
      PENDING: 'bg-yellow-100 text-yellow-700',
      APPROVED: 'bg-green-100 text-green-700',
      FLAGGED: 'bg-red-100 text-red-700',
    }
    return (
      <span className={`text-xs px-2 py-0.5 rounded-full ${colors[s] || 'bg-gray-100'}`}>
        {s}
      </span>
    )
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Timesheets</h1>

      <div className="mb-6">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8">
            {(['daily', 'pay-period'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === tab
                    ? 'border-green-600 text-green-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab === 'daily' ? 'Daily review' : 'Pay period review'}
              </button>
            ))}
          </nav>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDateFilter(new Date(new Date(dateFilter).getTime() - 86400000).toISOString().slice(0, 10))}
            className="p-2 hover:bg-gray-100 rounded transition-colors text-lg leading-none"
          >
            &lt;
          </button>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none"
          />
          <button
            onClick={() => setDateFilter(new Date(new Date(dateFilter).getTime() + 86400000).toISOString().slice(0, 10))}
            className="p-2 hover:bg-gray-100 rounded transition-colors text-lg leading-none"
          >
            &gt;
          </button>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setFilterFlagged(false)}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${!filterFlagged ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            All ({entries.length})
          </button>
          <button
            onClick={() => setFilterFlagged(true)}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${filterFlagged ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            Needs review ({entries.filter((e) => e.status === 'FLAGGED').length})
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-gray-400">Loading timesheets...</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-4 py-3 font-medium">Team member</th>
                <th className="px-4 py-3 font-medium">Clock in</th>
                <th className="px-4 py-3 font-medium">Clock out</th>
                <th className="px-4 py-3 font-medium">Worked</th>
                <th className="px-4 py-3 font-medium">Breaks</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((entry) => {
                const name = `${entry.employee.user.first_name} ${entry.employee.user.last_name}`.trim()
                return (
                  <tr key={entry.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="bg-green-100 rounded-full w-8 h-8 flex items-center justify-center text-xs font-bold text-green-600">
                          {initial(name)}
                        </div>
                        <span className="font-medium text-gray-800">{name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{formatTime(entry.clock_in)}</td>
                    <td className="px-4 py-3 text-gray-600">{entry.clock_out ? formatTime(entry.clock_out) : '—'}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium">{hoursDiff(entry.clock_in, entry.clock_out, entry.break_minutes)}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{entry.break_minutes > 0 ? `${entry.break_minutes} min` : '—'}</td>
                    <td className="px-4 py-3">{statusBadge(entry.status)}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        {entry.status !== 'APPROVED' && (
                          <button
                            onClick={() => approveMut.mutate(entry.id)}
                            disabled={approveMut.isPending}
                            className="text-green-600 hover:text-green-800 text-xs font-medium disabled:opacity-50"
                          >
                            Approve
                          </button>
                        )}
                        {entry.status !== 'FLAGGED' && (
                          <button
                            onClick={() => flagMut.mutate(entry.id)}
                            disabled={flagMut.isPending}
                            className="text-red-600 hover:text-red-800 text-xs font-medium disabled:opacity-50"
                          >
                            Flag
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}

        {!isLoading && filtered.length === 0 && (
          <div className="p-8 text-center text-gray-400">No time entries found for this period.</div>
        )}
      </div>

      <div className="mt-4 bg-white rounded-lg shadow p-4 flex gap-6 text-sm">
        <div>
          <span className="text-gray-400">Total entries:</span>{' '}
          <span className="font-medium">{entries.length}</span>
        </div>
        <div>
          <span className="text-gray-400">Approved:</span>{' '}
          <span className="font-medium text-green-600">{entries.filter((e) => e.status === 'APPROVED').length}</span>
        </div>
        <div>
          <span className="text-gray-400">Flagged:</span>{' '}
          <span className="font-medium text-red-600">{entries.filter((e) => e.status === 'FLAGGED').length}</span>
        </div>
        <div>
          <span className="text-gray-400">Total break minutes:</span>{' '}
          <span className="font-medium">{paidBreakSum}</span>
        </div>
      </div>
    </div>
  )
}
