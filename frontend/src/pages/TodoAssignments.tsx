import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { unwrapResults } from '../services/api'

interface Employee {
  id: number
  user: { id: number; first_name: string; last_name: string }
}

interface TaskTemplate {
  id: number
  name: string
}

interface TaskAssignmentItem {
  id: number
  description: string
  is_completed: boolean
  completed_at: string | null
}

interface TaskAssignment {
  id: number
  employee: Employee
  employee_id: number
  template: number | null
  template_name: string
  assigned_by: number
  assigned_at: string
  is_completed: boolean
  completed_at: string | null
  items: TaskAssignmentItem[]
}

const fetchAssignments = async (): Promise<TaskAssignment[]> => {
  const res = await api.get('/task-assignments/')
  return unwrapResults<TaskAssignment>(res.data)
}

const fetchEmployees = async (): Promise<Employee[]> => {
  const res = await api.get('/employees/')
  return unwrapResults<Employee>(res.data)
}

const fetchTemplates = async (): Promise<TaskTemplate[]> => {
  const res = await api.get('/task-templates/')
  return unwrapResults<TaskTemplate>(res.data)
}

export default function TodoAssignments() {
  const queryClient = useQueryClient()
  const [employeeId, setEmployeeId] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [filterEmployee, setFilterEmployee] = useState('')

  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['task-assignments'],
    queryFn: fetchAssignments,
  })

  const { data: employees = [] } = useQuery({ queryKey: ['employees'], queryFn: fetchEmployees })
  const { data: templates = [] } = useQuery({ queryKey: ['task-templates'], queryFn: fetchTemplates })

  const assignMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/task-assignments/', {
        employee_id: Number(employeeId),
        template: Number(templateId) || null,
      })
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-assignments'] })
      setEmployeeId('')
      setTemplateId('')
    },
  })

  const completeMutation = useMutation({
    mutationFn: async ({ id, completed }: { id: number; completed: boolean }) =>
      api.patch(`/task-assignment-items/${id}/`, { is_completed: completed }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['task-assignments'] }),
  })

  const finishMutation = useMutation({
    mutationFn: async (id: number) => api.patch(`/task-assignments/${id}/`, { is_completed: true }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['task-assignments'] }),
  })

  const filtered = assignments.filter(
    (a) => !filterEmployee || a.employee.id === Number(filterEmployee),
  )

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Aufgaben zuweisen</h1>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h2 className="text-lg font-bold mb-4">Neue Zuweisung</h2>
        <div className="flex gap-3 items-end flex-wrap">
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Mitarbeiter</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none"
            >
              <option value="">Mitarbeiter wählen</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.user.first_name} {e.user.last_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Checkliste</label>
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none"
            >
              <option value="">Checkliste wählen</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <button
            onClick={() => assignMutation.mutate()}
            disabled={!employeeId || !templateId || assignMutation.isPending}
            className="px-4 py-2 bg-lilac-800 text-white rounded-lg text-sm font-medium hover:bg-lilac-900 disabled:opacity-50 transition-colors"
          >
            {assignMutation.isPending ? 'Weise zu...' : 'Zuweisen'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b flex items-center justify-between">
          <h2 className="text-lg font-bold">Zuweisungen</h2>
          <select
            value={filterEmployee}
            onChange={(e) => setFilterEmployee(e.target.value)}
            className="border rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none"
          >
            <option value="">Alle Mitarbeiter</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.user.first_name} {e.user.last_name}</option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <div className="p-6 text-gray-500">Lade...</div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-gray-400">Keine Zuweisungen</div>
        ) : (
          <div className="divide-y">
            {filtered.map((a) => (
              <div key={a.id} className="p-6">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <span className="font-medium text-gray-800">
                      {a.employee.user.first_name} {a.employee.user.last_name}
                    </span>
                    <span className="text-gray-400 mx-2">—</span>
                    <span className="text-sm text-gray-600">{a.template_name}</span>
                  </div>
                  <div className="flex gap-2 items-center">
                    <span className={`text-xs px-2 py-1 rounded-full ${a.is_completed ? 'bg-lilac-100 text-lilac-800' : 'bg-yellow-100 text-yellow-700'}`}>
                      {a.is_completed ? 'Erledigt' : 'Offen'}
                    </span>
                    {!a.is_completed && (
                      <button
                        onClick={() => finishMutation.mutate(a.id)}
                        className="text-xs text-lilac-800 hover:text-lilac-800 font-medium transition-colors"
                      >
                        Als erledigt markieren
                      </button>
                    )}
                  </div>
                </div>
                {a.items.length > 0 && (
                  <ul className="ml-4 space-y-1 mt-2">
                    {a.items.map((item) => (
                      <li key={item.id} className="flex items-center gap-2 text-sm">
                        <button
                          onClick={() => completeMutation.mutate({ id: item.id, completed: !item.is_completed })}
                          className={`w-4 h-4 rounded border flex items-center justify-center text-xs transition-colors ${
                            item.is_completed ? 'bg-lilac-500 border-lilac-500 text-white' : 'border-gray-300 hover:border-gray-400'
                          }`}
                        >
                          {item.is_completed && '✓'}
                        </button>
                        <span className={item.is_completed ? 'line-through text-gray-400' : 'text-gray-700'}>
                          {item.description}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-gray-400 mt-2">
                  Zugewiesen am {new Date(a.assigned_at).toLocaleString('de-DE')}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
