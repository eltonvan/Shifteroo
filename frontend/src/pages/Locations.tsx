import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { unwrapResults } from '../services/api'

interface Location {
  id: number
  company: number
  company_name: string
  name: string
  address: string
  geofence_radius: number
  coordinates: string
}

export default function Locations() {
  const queryClient = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ name: '', address: '', geofence_radius: '100', coordinates: '' })
  const [saving, setSaving] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)

  const { data: locations = [], isLoading } = useQuery({
    queryKey: ['locations'],
    queryFn: async () => unwrapResults<Location>((await api.get('/locations/')).data),
  })

  const deleteMut = useMutation({
    mutationFn: (id: number) => api.delete(`/locations/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['locations'] }),
  })

  async function handleSave() {
    setSaving(true)
    try {
      const payload = {
        company: locations[0]?.company || 1,
        name: form.name,
        address: form.address,
        geofence_radius: parseFloat(form.geofence_radius),
        coordinates: form.coordinates || '0,0',
      }
      if (editId) {
        await api.patch(`/locations/${editId}/`, payload)
      } else {
        await api.post('/locations/', payload)
      }
      queryClient.invalidateQueries({ queryKey: ['locations'] })
      setShowAdd(false)
      setForm({ name: '', address: '', geofence_radius: '100', coordinates: '' })
      setEditId(null)
    } catch (err: any) {
      alert('Fehler: ' + JSON.stringify(err?.response?.data || err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Standorte</h1>
        <button onClick={() => { setShowAdd(true); setEditId(null); setForm({ name: '', address: '', geofence_radius: '100', coordinates: '' }) }}
          className="px-5 py-2.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700">
          + Standort hinzufügen
        </button>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {isLoading ? <p className="text-gray-400">Lade...</p> : locations.map((loc) => (
          <div key={loc.id} className="bg-white rounded-xl border p-5 hover:shadow-md transition-shadow">
            <h3 className="font-bold text-gray-800">{loc.name}</h3>
            <p className="text-sm text-gray-500 mt-1">{loc.address}</p>
            <p className="text-xs text-gray-400 mt-2">Geofence: {loc.geofence_radius}m • {loc.coordinates}</p>
            <div className="flex gap-2 mt-3">
              <button onClick={() => { setEditId(loc.id); setForm({ name: loc.name, address: loc.address, geofence_radius: String(loc.geofence_radius), coordinates: loc.coordinates }); setShowAdd(true) }}
                className="text-xs text-green-600 hover:text-green-800 font-medium">Bearbeiten</button>
              <button onClick={() => { if (confirm('Standort löschen?')) deleteMut.mutate(loc.id) }}
                className="text-xs text-red-600 hover:text-red-800 font-medium">Löschen</button>
            </div>
          </div>
        ))}
        {!isLoading && locations.length === 0 && <p className="text-gray-400 col-span-2">Keine Standorte vorhanden.</p>}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg mb-4">{editId ? 'Standort bearbeiten' : 'Neuer Standort'}</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Name</label>
                <input type="text" value={form.name} onChange={(e) => setForm({...form, name: e.target.value})}
                  className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Adresse</label>
                <input type="text" value={form.address} onChange={(e) => setForm({...form, address: e.target.value})}
                  className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Geofence (m)</label>
                  <input type="number" value={form.geofence_radius} onChange={(e) => setForm({...form, geofence_radius: e.target.value})}
                    className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Koordinaten</label>
                  <input type="text" value={form.coordinates} onChange={(e) => setForm({...form, coordinates: e.target.value})} placeholder="lat,lon"
                    className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Abbrechen</button>
                <button onClick={handleSave} disabled={saving}
                  className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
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