import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

/** Tells managers why saving fails once the trial is over. Staff only clock, which still works. */
export default function ReadOnlyNotice() {
  const membership = useAuth().user?.membership
  if (!membership?.read_only || membership.role === 'EMPLOYEE') return null
  return (
    <div role="status" className="mb-6 rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-900">
      <strong>Lesemodus:</strong> Planung und Verwaltung sind gesperrt. Stempeln und Datenexport funktionieren weiter.{' '}
      {membership.role === 'OWNER'
        ? <Link to="/billing" className="font-semibold underline">Jetzt bestellen</Link>
        : 'Bitte wenden Sie sich an den Inhaber.'}
    </div>
  )
}
