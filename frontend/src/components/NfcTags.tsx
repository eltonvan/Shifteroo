import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api, { fetchAll, formatApiErrors } from '../services/api'

export default function NfcTags() {
  const [links, setLinks] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const { data: locations = [] } = useQuery({
    queryKey: ['locations', 'all'],
    queryFn: () => fetchAll<{ id: number; name: string }>('/locations/'),
  })

  const show = async (id: number) => {
    setError('')
    try {
      const res = await api.get(`/locations/${id}/tap-tag/`)
      setLinks((all) => ({ ...all, [id]: `${window.location.origin}/tap?t=${res.data.tag}` }))
    } catch (err) {
      setError(formatApiErrors(err, 'Nicht möglich').join(' '))
    }
  }

  return (
    <section className="bg-white rounded-lg shadow p-6 mt-6">
      <h2 className="text-lg font-bold mb-1">NFC-Tags zum Stempeln mit dem Handy</h2>
      <p className="text-sm text-stone-600 mb-4">
        Schreiben Sie die Adresse mit einer NFC-App (z. B. „NFC Tools“) als URL auf einen Tag und kleben Sie ihn an den Eingang.
        Gestempelt wird nur, wenn das Handy im selben Netz ist wie das Tablet des Standorts.
      </p>
      {error && <p className="text-red-600 text-sm mb-2">{error}</p>}
      <ul className="space-y-2">
        {locations.map((location) => (
          <li key={location.id} className="flex flex-wrap items-center gap-3 text-sm">
            <span className="w-48 text-stone-800">{location.name}</span>
            {links[location.id] ? (
              <code className="bg-paper border border-hairline rounded px-2 py-1 break-all select-all">{links[location.id]}</code>
            ) : (
              <button type="button" onClick={() => show(location.id)} className="text-accent underline">Adresse anzeigen</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
