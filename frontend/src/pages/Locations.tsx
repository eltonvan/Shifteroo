import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api, { formatApiErrors } from '../services/api'
import { useLocations } from '../services/lists'

const EMPTY = { name: '', address: '' }

export default function Locations() {
  const queryClient = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [listError, setListError] = useState('')
  const [saving, setSaving] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)

  const { data: locations = [], isLoading } = useLocations()

  const deleteMut = useMutation({
    mutationFn: (id: number) => api.delete(`/locations/${id}/`),
    onMutate: () => setListError(''),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['locations'] }),
    onError: (err) => setListError(formatApiErrors(err, 'Löschen fehlgeschlagen').join(' · ')),
  })

  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      if (editId) {
        await api.patch(`/locations/${editId}/`, form)
      } else {
        await api.post('/locations/', { ...form, geofence_radius: 100, coordinates: '0,0' }) // required by the API, not used yet
      }
      queryClient.invalidateQueries({ queryKey: ['locations'] })
      setShowAdd(false)
      setForm(EMPTY)
      setEditId(null)
    } catch (err) {
      setError(formatApiErrors(err).join(' · '))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Standorte</h1>
        <button onClick={() => { setShowAdd(true); setEditId(null); setForm(EMPTY) }}
          className="px-5 py-2.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink">
          + Standort hinzufügen
        </button>
      </div>

      {listError && <p role="alert" className="text-red-600 text-sm bg-red-50 p-2 rounded mb-4">{listError}</p>}

      <div className="grid md:grid-cols-2 gap-4">
        {isLoading ? <p className="text-stone-400">Lade...</p> : locations.map((loc) => (
          <div key={loc.id} className="bg-white rounded-xl border p-5 hover:shadow-cardHover transition-shadow">
            <h3 className="font-bold text-stone-800">{loc.name}</h3>
            <p className="text-sm text-stone-500 mt-1">{loc.address}</p>
            <div className="flex gap-2 mt-3">
              <button onClick={() => { setEditId(loc.id); setForm({ name: loc.name, address: loc.address }); setShowAdd(true) }}
                className="text-xs text-accent hover:text-accent font-medium">Bearbeiten</button>
              <button onClick={() => { if (confirm('Standort löschen?')) deleteMut.mutate(loc.id) }}
                className="text-xs text-red-600 hover:text-red-800 font-medium">Löschen</button>
            </div>
          </div>
        ))}
        {!isLoading && locations.length === 0 && <p className="text-stone-400 col-span-2">Keine Standorte vorhanden.</p>}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-2xl shadow-cardHover w-full max-w-md p-6 mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg mb-4">{editId ? 'Standort bearbeiten' : 'Neuer Standort'}</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Name</label>
                <input type="text" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})}
                  className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">Adresse</label>
                <input type="text" value={form.address} onChange={(e) => setForm({...form, address: e.target.value})}
                  className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
              </div>
              {error && <p role="alert" className="text-red-600 text-xs bg-red-50 p-2 rounded">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 rounded-lg">Abbrechen</button>
                <button onClick={handleSave} disabled={saving}
                  className="px-4 py-2 text-sm bg-accent text-white rounded-lg hover:bg-ink disabled:opacity-50">
                  {saving ? 'Speichere...' : 'Speichern'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}