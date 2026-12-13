import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import api, { formatApiErrors } from '../services/api'

const LOCATION_FIELD_LABELS: Record<string, string> = { name: 'Name', address: 'Adresse' }

// Flat errors come from formatApiErrors; errors under `location` are nested objects, so they are listed separately.
function setupErrors(err: any): string[] {
  const data = err?.response?.data
  const nested = data?.location
  if (data && typeof data === 'object' && nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const { location: _ignored, ...flat } = data
    const locationMessages = Object.entries(nested).flatMap(([field, msgs]) =>
      (Array.isArray(msgs) ? msgs : [msgs]).map((m) => `Standort, ${LOCATION_FIELD_LABELS[field] ?? field}: ${m}`)
    )
    return [...formatApiErrors({ response: { data: flat } }), ...locationMessages]
  }
  return formatApiErrors(err, 'Firma konnte nicht angelegt werden')
}

export default function CompanySetup() {
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [taxId, setTaxId] = useState('')
  const [locationName, setLocationName] = useState('')
  const [locationAddress, setLocationAddress] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const { refreshUser, logout } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrors([])
    setSaving(true)
    try {
      await api.post('/onboarding/company/', {
        name,
        address,
        tax_id: taxId,
        location: { name: locationName, address: locationAddress },
      })
      await refreshUser()
    } catch (err: any) {
      // 409: a company already exists for this account, so reload membership to leave this screen.
      if (err?.response?.status === 409) {
        await refreshUser().catch(() => {})
      }
      setErrors(setupErrors(err))
    } finally {
      setSaving(false)
    }
  }

  const inputClass = 'w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors'
  const labelClass = 'block text-sm font-medium text-ink/70 mb-1'

  return (
    <div className="flex items-center justify-center min-h-[80vh] bg-paper">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-card p-8">
        <div className="flex justify-center mb-6">
          <div className="bg-accent text-white w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-xl">S</div>
        </div>
        <h1 className="text-2xl font-extrabold mb-2 text-center text-ink">Firma einrichten</h1>
        <p className="text-sm text-ink/50 text-center mb-6">Lege deine Firma und den ersten Standort an, um loszulegen.</p>
        {errors.length > 0 && (
          <div className="bg-red-50 text-red-600 p-3 rounded-xl mb-4 text-sm space-y-1">
            {errors.map((msg, i) => <p key={i}>{msg}</p>)}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-4">
            <legend className="text-xs font-semibold uppercase tracking-wide text-ink/40 mb-2">Firma</legend>
            <div>
              <label htmlFor="setup-company-name" className={labelClass}>Firmenname</label>
              <input id="setup-company-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="setup-company-address" className={labelClass}>Firmenadresse</label>
              <input id="setup-company-address" type="text" value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="setup-tax-id" className={labelClass}>Steuernummer / USt-IdNr.</label>
              <input id="setup-tax-id" type="text" value={taxId} onChange={(e) => setTaxId(e.target.value)} className={inputClass} required />
            </div>
          </fieldset>
          <fieldset className="space-y-4">
            <legend className="text-xs font-semibold uppercase tracking-wide text-ink/40 mb-2">Erster Standort</legend>
            <div>
              <label htmlFor="setup-location-name" className={labelClass}>Standortname</label>
              <input id="setup-location-name" type="text" value={locationName} onChange={(e) => setLocationName(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="setup-location-address" className={labelClass}>Standortadresse</label>
              <input id="setup-location-address" type="text" value={locationAddress} onChange={(e) => setLocationAddress(e.target.value)} className={inputClass} required />
            </div>
          </fieldset>
          <button type="submit" disabled={saving}
            className="w-full py-3 bg-accent text-white border border-accent hover:bg-ink rounded-full font-bold transition-all hover:scale-[1.02] disabled:opacity-50">
            {saving ? 'Speichere...' : 'Firma anlegen'}
          </button>
        </form>
        <p className="text-center text-sm text-ink/50 mt-4">
          <button type="button" onClick={() => { logout(); navigate('/login') }}
            className="text-red-600 hover:text-red-800 font-semibold transition-colors">Abmelden</button>
        </p>
      </div>
    </div>
  )
}
