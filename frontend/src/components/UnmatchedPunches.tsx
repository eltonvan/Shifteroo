import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import api, { fetchAll } from '../services/api'

interface Punch {
  id: number
  employee_name: string
  location_name: string
  action: 'IN' | 'OUT'
  punched_at: string
  message: string
}

/** Tablet punches that could not be booked; a manager books them by hand. */
export default function UnmatchedPunches() {
  const queryClient = useQueryClient()
  const { data: punches = [] } = useQuery({
    queryKey: ['kiosk-punches'],
    queryFn: () => fetchAll<Punch>('/kiosk-punches/', { status: 'CONFLICT', resolved: 'false' }),
  })
  const resolve = useMutation({
    mutationFn: (id: number) => api.post(`/kiosk-punches/${id}/resolve/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['kiosk-punches'] }),
  })

  if (!punches.length) return null
  return (
    <section className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-4">
      <h2 className="font-bold text-stone-800">Nicht zugeordnete Stempelungen</h2>
      <p className="text-sm text-stone-600 mb-2">Bitte die Zeit unten nachtragen oder korrigieren und dann als erledigt markieren.</p>
      <ul className="space-y-1">
        {punches.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              <strong>{p.employee_name}</strong> · {p.action === 'IN' ? 'Kommen' : 'Gehen'}{' '}
              {new Date(p.punched_at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} · {p.location_name} · {p.message}
            </span>
            <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate(p.id)} className="text-accent underline">
              Erledigt
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
