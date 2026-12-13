import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { unwrapResults } from '../services/api'

interface PairingCode {
  id: number
  location: number
  location_name: string
  code: string
  created_by_name: string
  created_at: string
  expires_at: string
  used_at: string | null
  is_valid: boolean
}

interface Location {
  id: number
  name: string
}

const fetchCodes = async (): Promise<PairingCode[]> => {
  const res = await api.get('/pairing-codes/')
  return unwrapResults<PairingCode>(res.data)
}

const fetchLocations = async (): Promise<Location[]> => {
  const res = await api.get('/locations/')
  return unwrapResults<Location>(res.data)
}

export default function KioskPairing() {
  const queryClient = useQueryClient()
  const [locationId, setLocationId] = useState('')

  const { data: codes = [], isLoading } = useQuery({
    queryKey: ['pairing-codes'],
    queryFn: fetchCodes,
  })

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: fetchLocations,
  })

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/pairing-codes/', { location: Number(locationId) })
      return res.data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pairing-codes'] })
      setLocationId('')
    },
  })

  const sorted = [...codes].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  return (
    <div>
      <h1 className="text-2xl font-bold text-stone-800 mb-6">Kopplungscodes</h1>
      <p className="text-sm text-stone-600 -mt-4 mb-6">
        Die Stempeluhr öffnen Sie auf dem Tablet unter{' '}
        <a href="/kiosk" target="_blank" rel="noreferrer" className="text-accent underline">{window.location.origin}/kiosk</a>
        {' '}und geben dort den Code ein. Auf dem Tablet sollte niemand angemeldet bleiben.
      </p>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h2 className="text-lg font-bold mb-4">Neuen Code generieren</h2>
        <div className="flex gap-3 items-end">
          <div>
            <label className="block text-sm font-medium text-stone-600 mb-1">Standort</label>
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-muted focus:outline-none"
            >
              <option value="">Standort wählen</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>{loc.name}</option>
              ))}
            </select>
          </div>
          <button
            onClick={() => createMutation.mutate()}
            disabled={!locationId || createMutation.isPending}
            className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink disabled:opacity-50 transition-colors"
          >
            {createMutation.isPending ? 'Generiere...' : 'Code generieren'}
          </button>
        </div>
        {createMutation.isSuccess && createMutation.data && (
          <div className="mt-4 p-4 bg-paper border border-hairline rounded-lg">
            <p className="text-sm font-medium text-accent">Neuer Kopplungscode:</p>
            <p className="text-2xl font-bold text-accent tracking-widest mt-1">{createMutation.data.code}</p>
            <p className="text-xs text-accent mt-1">Gültig für 15 Minuten • Nach Verwendung einmalig</p>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <h2 className="text-lg font-bold px-6 pt-6 pb-2 border-b">Vorhandene Codes</h2>
        <table className="w-full">
          <thead>
            <tr className="border-b bg-stone-50 text-left">
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Code</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Standort</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Erstellt von</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Erstellt</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Läuft ab</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Status</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-stone-400">Keine Codes vorhanden</td></tr>
            ) : sorted.map((c) => (
              <tr key={c.id} className="border-b hover:bg-stone-50">
                <td className="px-4 py-3 text-sm font-mono font-bold text-stone-800">{c.code}</td>
                <td className="px-4 py-3 text-sm text-stone-600">{c.location_name}</td>
                <td className="px-4 py-3 text-sm text-stone-600">{c.created_by_name}</td>
                <td className="px-4 py-3 text-sm text-stone-600">{new Date(c.created_at).toLocaleString('de-DE')}</td>
                <td className="px-4 py-3 text-sm text-stone-600">{new Date(c.expires_at).toLocaleString('de-DE')}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-1 rounded-full ${
                    c.used_at ? 'bg-stone-100 text-stone-500' :
                    c.is_valid ? 'bg-wash text-accent' : 'bg-red-100 text-red-700'
                  }`}>
                    {c.used_at ? 'Verwendet' : c.is_valid ? 'Aktiv' : 'Abgelaufen'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
