import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import api, { fetchAll, formatApiErrors } from '../services/api'
import { personName, useEmployees } from '../services/lists'

interface Task {
  id: number
  title: string
  description: string
  assigned_to: { id: number; user: { id: number; first_name: string; last_name: string } } | null
  frequency: string
  status: string
}

const FREQUENCIES: Record<string, string> = { DAILY: 'Täglich', WEEKLY: 'Wöchentlich', MONTHLY: 'Monatlich' }
const STATUSES: Record<string, string> = { PENDING: 'Offen', IN_PROGRESS: 'In Arbeit', COMPLETED: 'Erledigt' }
const EMPTY = { title: '', description: '', assigned_to_id: 0, frequency: 'DAILY' }

const field = 'w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-muted focus:outline-none'
const label = 'block text-sm font-medium text-stone-700 mb-1'

export default function TaskManager() {
  const queryClient = useQueryClient()
  const role = useAuth().user?.membership?.role
  const canManage = role === 'OWNER' || role === 'SUPERVISOR'
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [statusFilter, setStatusFilter] = useState('')

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks', statusFilter],
    queryFn: () => fetchAll<Task>('/tasks/', statusFilter ? { status: statusFilter } : undefined),
  })
  const { data: employees = [] } = useEmployees(canManage)

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['tasks'] })
  const create = useMutation({
    mutationFn: () => api.post('/tasks/', form),
    onSuccess: () => { refresh(); setShowForm(false); setForm(EMPTY) },
  })
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => api.patch(`/tasks/${id}/`, { status }),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/tasks/${id}/`),
    onSuccess: refresh,
  })
  const failed = create.error || setStatus.error || remove.error

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Aufgaben</h1>
        {canManage && (
          <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 bg-accent text-white rounded-lg hover:bg-ink transition-colors text-sm">
            {showForm ? 'Abbrechen' : '+ Aufgabe'}
          </button>
        )}
      </div>

      {failed && <p role="alert" className="mb-4 rounded bg-red-50 p-2 text-sm text-red-700">{formatApiErrors(failed).join(' · ')}</p>}

      {showForm && (
        <form className="bg-white rounded-lg shadow p-6 mb-6" onSubmit={(e) => { e.preventDefault(); create.mutate() }}>
          <h2 className="text-lg font-semibold mb-4">Neue Aufgabe</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label htmlFor="task-title" className={label}>Titel</label>
              <input id="task-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} />
            </div>
            <div>
              <label htmlFor="task-person" className={label}>Zuständig</label>
              <select id="task-person" value={form.assigned_to_id} onChange={(e) => setForm({ ...form, assigned_to_id: Number(e.target.value) })} className={field}>
                <option value={0}>Mitarbeiter wählen</option>
                {employees.filter((e) => e.is_active).map((e) => <option key={e.id} value={e.id}>{personName(e.user)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="task-frequency" className={label}>Häufigkeit</label>
              <select id="task-frequency" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} className={field}>
                {Object.entries(FREQUENCIES).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="task-description" className={label}>Beschreibung</label>
              <textarea id="task-description" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field} />
            </div>
          </div>
          <button disabled={!form.title.trim() || !form.assigned_to_id || create.isPending}
            className="px-4 py-2 bg-accent text-white rounded-lg hover:bg-ink disabled:opacity-50 transition-colors">
            {create.isPending ? 'Speichere...' : 'Speichern'}
          </button>
        </form>
      )}

      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b flex flex-wrap items-center gap-2">
          {[['', 'Alle'], ...Object.entries(STATUSES)].map(([value, text]) => (
            <button key={value} aria-pressed={statusFilter === value} onClick={() => setStatusFilter(value)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${statusFilter === value ? 'bg-accent text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'}`}>
              {text}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-stone-400">Lade Aufgaben...</div>
        ) : tasks.length === 0 ? (
          <div className="p-8 text-center text-stone-400">Keine Aufgaben.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-50 text-left text-stone-500">
                  {['Aufgabe', 'Zuständig', 'Häufigkeit', 'Status', ''].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {tasks.map((task) => (
                  <tr key={task.id} className="hover:bg-stone-50 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-medium text-stone-800">{task.title}</p>
                      {task.description && <p className="text-xs text-stone-500 mt-0.5">{task.description}</p>}
                    </td>
                    <td className="px-4 py-3 text-stone-600">{task.assigned_to ? personName(task.assigned_to.user) : '—'}</td>
                    <td className="px-4 py-3 text-stone-600">{FREQUENCIES[task.frequency] ?? task.frequency}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${task.status === 'PENDING' ? 'bg-stone-100 text-stone-800' : 'bg-wash text-accent'}`}>
                        {STATUSES[task.status] ?? task.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-3 text-xs font-medium">
                        <button className="text-accent hover:underline"
                          onClick={() => setStatus.mutate({ id: task.id, status: task.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED' })}>
                          {task.status === 'COMPLETED' ? 'Wieder öffnen' : 'Erledigt'}
                        </button>
                        {canManage && (
                          <button className="text-red-600 hover:underline"
                            onClick={() => { if (confirm(`Aufgabe „${task.title}“ löschen?`)) remove.mutate(task.id) }}>
                            Löschen
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
