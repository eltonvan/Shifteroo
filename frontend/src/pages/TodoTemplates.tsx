import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import api, { fetchAll, formatApiErrors } from '../services/api'

interface TaskTemplateItem {
  id?: number
  description: string
  order: number
}

interface TaskTemplate {
  id: number
  name: string
  items: TaskTemplateItem[]
  created_at: string
}

const fetchTemplates = () => fetchAll<TaskTemplate>('/task-templates/')

export default function TodoTemplates() {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [items, setItems] = useState<string[]>([''])
  const canDelete = useAuth().user?.membership?.role === 'OWNER'

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['task-templates'],
    queryFn: fetchTemplates,
  })

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/task-templates/', { name })
      const template = res.data
      for (let i = 0; i < items.length; i++) {
        if (items[i].trim()) {
          await api.post('/task-template-items/', { template: template.id, description: items[i].trim(), order: i })
        }
      }
      return template
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-templates'] })
      setName('')
      setItems([''])
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => api.delete(`/task-templates/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['task-templates'] }),
  })

  const addItem = () => setItems([...items, ''])
  const updateItem = (idx: number, val: string) => {
    const next = [...items]
    next[idx] = val
    setItems(next)
  }
  const removeItem = (idx: number) => {
    if (items.length > 1) setItems(items.filter((_, i) => i !== idx))
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-stone-800 mb-6">Aufgaben-Checklisten</h1>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h2 className="text-lg font-bold mb-4">Neue Checkliste</h2>
        <div className="space-y-3">
          <input
            type="text"
            placeholder="Name (z.B. Schließdienst, Reinigung)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-muted focus:outline-none"
          />
          <div className="space-y-2">
            {items.map((item, idx) => (
              <div key={idx} className="flex gap-2 items-center">
                <input
                  type="text"
                  placeholder={`Punkt ${idx + 1}`}
                  value={item}
                  onChange={(e) => updateItem(idx, e.target.value)}
                  className="flex-1 border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-muted focus:outline-none"
                />
                <button onClick={() => removeItem(idx)} className="text-red-500 hover:text-red-700 text-sm px-2">✕</button>
              </div>
            ))}
          </div>
          <div className="flex gap-3">
            <button onClick={addItem} className="text-accent text-sm font-medium hover:text-accent transition-colors">
              + Punkt hinzufügen
            </button>
            <button
              onClick={() => createMutation.mutate()}
              disabled={!name.trim() || createMutation.isPending}
              className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink disabled:opacity-50 transition-colors"
            >
              {createMutation.isPending ? 'Erstelle...' : 'Checkliste erstellen'}
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b">
          <h2 className="text-lg font-bold">Vorhandene Checklisten</h2>
          {(createMutation.error || deleteMutation.error) && (
            <p role="alert" className="mt-2 text-sm text-red-700">{formatApiErrors(createMutation.error || deleteMutation.error).join(' · ')}</p>
          )}
        </div>
        {isLoading ? (
          <div className="p-6 text-stone-500">Lade...</div>
        ) : templates.length === 0 ? (
          <div className="p-6 text-stone-400">Noch keine Checklisten erstellt</div>
        ) : (
          <div className="divide-y">
            {templates.map((t) => (
              <div key={t.id} className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-stone-800">{t.name}</h3>
                  {canDelete && (
                    <button
                      onClick={() => {
                        if (confirm(`Checkliste „${t.name}“ löschen? Alle Zuweisungen dieser Checkliste werden mitgelöscht, auch erledigte.`)) deleteMutation.mutate(t.id)
                      }}
                      className="text-red-500 hover:text-red-700 text-sm font-medium transition-colors"
                    >
                      Löschen
                    </button>
                  )}
                </div>
                {t.items.length === 0 ? (
                  <p className="text-xs text-stone-400">Keine Punkte</p>
                ) : (
                  <ul className="space-y-1">
                    {t.items.map((item, idx) => (
                      <li key={item.id ?? idx} className="flex items-center gap-2 text-sm text-stone-600">
                        <span className="text-stone-300">{idx + 1}.</span>
                        {item.description}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
