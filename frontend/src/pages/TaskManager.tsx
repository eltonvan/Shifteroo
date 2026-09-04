import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { unwrapResults } from '../services/api'

interface Task {
  id: number
  title: string
  description: string
  assigned_to: { id: number; user: { id: number; first_name: string; last_name: string } } | null
  frequency: string
  status: string
  created_by: number
  created_at: string
  updated_at: string
}

interface Employee {
  id: number
  user: { id: number; first_name: string; last_name: string }
}

const fetchTasks = async (): Promise<Task[]> => {
  const res = await api.get('/tasks/')
  return unwrapResults<Task>(res.data)
}

const createTask = async (data: { title: string; description: string; assigned_to_id: number; frequency: string }) => {
  const res = await api.post('/tasks/', data)
  return res.data
}

const updateTask = async ({ id, ...data }: Partial<Task> & { id: number }) => {
  const res = await api.patch(`/tasks/${id}/`, data)
  return res.data
}

const deleteTask = async (id: number) => {
  await api.delete(`/tasks/${id}/`)
}

const fetchEmployees = async (): Promise<Employee[]> => {
  const res = await api.get('/employees/')
  return unwrapResults<Employee>(res.data)
}

const FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY'] as const
const STATUS_OPTIONS = ['PENDING', 'IN_PROGRESS', 'COMPLETED'] as const

export default function TaskManager() {
  const queryClient = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', assigned_to_id: 0, frequency: 'DAILY' })
  const [statusFilter, setStatusFilter] = useState('')

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks', statusFilter],
    queryFn: fetchTasks,
  })

  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: fetchEmployees,
  })

  const createMutation = useMutation({
    mutationFn: createTask,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      setShowForm(false)
      setForm({ title: '', description: '', assigned_to_id: 0, frequency: 'DAILY' })
    },
  })

  const updateMutation = useMutation({
    mutationFn: updateTask,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })

  const deleteMutation = useMutation({
    mutationFn: deleteTask,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  })

  const frequencyLabel: Record<string, string> = { DAILY: 'Daily', WEEKLY: 'Weekly', MONTHLY: 'Monthly' }
  const statusColor: Record<string, string> = { PENDING: 'bg-gray-100 text-gray-800', IN_PROGRESS: 'bg-lilac-100 text-lilac-800', COMPLETED: 'bg-lilac-100 text-lilac-800' }
  const employeeName = (task: Task) =>
    task.assigned_to
      ? `${task.assigned_to.user.first_name} ${task.assigned_to.user.last_name}`.trim()
      : '—'

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Task Manager</h1>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-lilac-800 text-white rounded-lg hover:bg-lilac-900 transition-colors text-sm"
        >
          {showForm ? 'Cancel' : '+ Add Task'}
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Create New Task</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Task Title</label>
              <input type="text" value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Assigned To</label>
              <select value={form.assigned_to_id}
                onChange={(e) => setForm({ ...form, assigned_to_id: +e.target.value })}
                className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-lilac-500 focus:outline-none"
              >
                <option value={0}>Select employee...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.user.first_name} {emp.user.last_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Frequency</label>
              <select value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-lilac-500 focus:outline-none"
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>{frequencyLabel[f]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-lilac-500 focus:outline-none" rows={2} />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => createMutation.mutate(form)}
              disabled={!form.title || !form.assigned_to_id || createMutation.isPending}
              className="px-4 py-2 bg-lilac-800 text-white rounded-lg hover:bg-lilac-900 disabled:opacity-50 transition-colors"
            >
              {createMutation.isPending ? 'Saving...' : 'Save Task'}
            </button>
            <button onClick={() => setShowForm(false)}
              className="px-4 py-2 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b flex items-center gap-2">
          <span className="text-sm text-gray-500">Filter:</span>
          {['', ...STATUS_OPTIONS].map((s) => (
            <button
              key={s || 'all'}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                statusFilter === s ? 'bg-lilac-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {s || 'All'}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-gray-400">Loading tasks...</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-4 py-3 font-medium">Task</th>
                <th className="px-4 py-3 font-medium">Assigned To</th>
                <th className="px-4 py-3 font-medium">Frequency</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {tasks.map((task) => (
                <tr key={task.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-800">{task.title}</p>
                    {task.description && <p className="text-xs text-gray-400 mt-0.5">{task.description}</p>}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{employeeName(task)}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs bg-lilac-100 text-lilac-800 px-2 py-0.5 rounded-full">
                      {frequencyLabel[task.frequency] || task.frequency}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${statusColor[task.status] || 'bg-gray-100 text-gray-800'}`}>
                      {task.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {task.status !== 'COMPLETED' && (
                        <button
                          onClick={() => updateMutation.mutate({ id: task.id, status: 'COMPLETED' })}
                          className="text-lilac-800 hover:text-lilac-800 text-xs font-medium"
                        >
                          Complete
                        </button>
                      )}
                      {task.status === 'COMPLETED' && (
                        <button
                          onClick={() => updateMutation.mutate({ id: task.id, status: 'PENDING' })}
                          className="text-gray-500 hover:text-gray-700 text-xs font-medium"
                        >
                          Reopen
                        </button>
                      )}
                      <button
                        onClick={() => deleteMutation.mutate(task.id)}
                        className="text-red-600 hover:text-red-800 text-xs font-medium"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {!isLoading && tasks.length === 0 && (
          <div className="p-8 text-center text-gray-400">No tasks found. Add your first task to get started!</div>
        )}
      </div>
    </div>
  )
}
