import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { unwrapResults } from '../services/api'

interface KioskDevice {
  id: number
  company: number
  location: number
  location_name: string
  name: string
  device_token: string
  is_active: boolean
  paired_at: string
  last_seen_at: string | null
}

const fetchDevices = async (): Promise<KioskDevice[]> => {
  const res = await api.get('/kiosk-devices/')
  return unwrapResults<KioskDevice>(res.data)
}

export default function KioskDevices() {
  const { data: devices = [], isLoading } = useQuery({
    queryKey: ['kiosk-devices'],
    queryFn: fetchDevices,
  })

  if (isLoading) return <div className="p-6 text-stone-500">Lade Geräte...</div>

  return (
    <div>
      <h1 className="text-2xl font-bold text-stone-800 mb-6">Gekoppelte Geräte</h1>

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
            </tr>
          </thead>
          <tbody>
            {devices.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-stone-400">Keine Geräte gekoppelt</td></tr>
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
                <td className="px-4 py-3 text-xs text-stone-400 font-mono max-w-[120px] truncate">{d.device_token.slice(0, 16)}…</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
