import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import NfcTags from '../components/NfcTags'
import api, { unwrapResults, formatApiErrors } from '../services/api'

interface KioskDevice {
  id: number
  company: number
  location: number
  location_name: string
  name: string
  token_hint: string
  is_active: boolean
  paired_at: string
  last_seen_at: string | null
}

const fetchDevices = async (): Promise<KioskDevice[]> => {
  const res = await api.get('/kiosk-devices/')
  return unwrapResults<KioskDevice>(res.data)
}

export default function KioskDevices() {
  const queryClient = useQueryClient()
  const [actionError, setActionError] = useState('')
  const { data: devices = [], isLoading } = useQuery({
    queryKey: ['kiosk-devices'],
    queryFn: fetchDevices,
  })

  const revokeMut = useMutation({
    mutationFn: (id: number) => api.patch(`/kiosk-devices/${id}/`, { is_active: false }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['kiosk-devices'] }),
    onError: (err) => setActionError(formatApiErrors(err, 'Sperren fehlgeschlagen').join(' · ')),
  })

  function handleRevoke(d: KioskDevice) {
    setActionError('')
    if (confirm(`Gerät "${d.name}" wirklich sperren?`)) revokeMut.mutate(d.id)
  }

  if (isLoading) return <div className="p-6 text-stone-500">Lade Geräte...</div>

  return (
    <div>
      <h1 className="text-2xl font-bold text-stone-800 mb-6">Gekoppelte Geräte</h1>

      {actionError && <p className="text-red-600 text-xs bg-red-50 p-2 rounded mb-4">{actionError}</p>}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b bg-stone-50 text-left">
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Name</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Standort</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Status</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Gekoppelt</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Zuletzt gesehen</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600">Token</th>
              <th className="px-4 py-3 text-sm font-medium text-stone-600"></th>
            </tr>
          </thead>
          <tbody>
            {devices.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-stone-400">Keine Geräte gekoppelt</td></tr>
            ) : devices.map((d) => (
              <tr key={d.id} className="border-b hover:bg-stone-50">
                <td className="px-4 py-3 text-sm font-medium text-stone-800">{d.name}</td>
                <td className="px-4 py-3 text-sm text-stone-600">{d.location_name}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-1 rounded-full ${d.is_active ? 'bg-wash text-accent' : 'bg-red-100 text-red-700'}`}>
                    {d.is_active ? 'Aktiv' : 'Inaktiv'}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-stone-600">{new Date(d.paired_at).toLocaleDateString('de-DE')}</td>
                <td className="px-4 py-3 text-sm text-stone-600">
                  {d.last_seen_at ? new Date(d.last_seen_at).toLocaleString('de-DE') : '—'}
                </td>
                <td className="px-4 py-3 text-xs text-stone-400 font-mono max-w-[120px] truncate">{d.token_hint}…</td>
                <td className="px-4 py-3">
                  {d.is_active && (
                    <button onClick={() => handleRevoke(d)}
                      className="text-red-600 hover:text-red-800 text-xs font-medium">Sperren</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <NfcTags />
    </div>
  )
}
