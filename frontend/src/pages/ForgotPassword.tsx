import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import api, { formatApiErrors } from '../services/api'
import Captcha from '../components/Captcha'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [captcha, setCaptcha] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api.post('/auth/password-reset/', { email, turnstile_token: captcha })
      setSent(res.data.message)
    } catch (err) {
      setError(formatApiErrors(err, 'Das hat nicht geklappt. Bitte erneut versuchen.').join(' '))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center justify-center min-h-[80vh] bg-paper">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card p-8">
        <h1 className="text-2xl font-extrabold mb-2 text-center text-ink">Passwort vergessen?</h1>
        {sent ? (
          <>
            <p role="status" className="bg-wash text-ink p-3 rounded-xl my-4 text-sm">{sent}</p>
            <p className="text-sm text-ink/60">Der Link ist eine Stunde gültig. Schauen Sie auch im Spam-Ordner nach.</p>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-4 mt-4">
            <p className="text-sm text-ink/60">
              Geben Sie die E-Mail-Adresse Ihres Kontos ein. Wir senden Ihnen einen Link zum Festlegen eines neuen Passworts.
            </p>
            <div>
              <label htmlFor="forgot-email" className="block text-sm font-medium text-ink/70 mb-1">E-Mail</label>
              <input id="forgot-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
            </div>
            <Captcha onToken={setCaptcha} />
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button disabled={busy || !email}
              className="w-full py-3 bg-accent text-white rounded-full font-bold disabled:opacity-50">
              {busy ? 'Senden...' : 'Link senden'}
            </button>
            <p className="text-xs text-ink/50">
              Kein E-Mail-Zugang? Bitten Sie Ihre Leitung, Ihr Passwort zurückzusetzen.
            </p>
          </form>
        )}
        <p className="text-center text-sm text-ink/50 mt-4">
          <Link to="/login" className="text-accent hover:underline font-semibold">Zurück zur Anmeldung</Link>
        </p>
      </div>
    </div>
  )
}
