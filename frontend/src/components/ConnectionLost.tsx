import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

const RETRY_MS = 5_000

/** Signed in, but the server does not answer (no connection, or it is restarting after an update). */
export default function ConnectionLost() {
  const { refreshUser } = useAuth()
  const [busy, setBusy] = useState(false)

  const retry = async () => {
    setBusy(true)
    await refreshUser().catch(() => {})
    setBusy(false)
  }

  useEffect(() => {
    const id = setInterval(() => { refreshUser().catch(() => {}) }, RETRY_MS)
    return () => clearInterval(id)
  })

  return (
    <div role="alert" className="mx-auto mt-16 max-w-sm p-6 text-center">
      <p className="text-lg text-ink">Der Server ist gerade nicht erreichbar.</p>
      <p className="mt-1 text-sm text-muted">Sie bleiben angemeldet. Es wird automatisch weiter versucht.</p>
      <button type="button" disabled={busy} onClick={retry} className="mt-4 rounded-xl bg-accent px-5 py-2 text-white disabled:opacity-50">
        Jetzt versuchen
      </button>
    </div>
  )
}
