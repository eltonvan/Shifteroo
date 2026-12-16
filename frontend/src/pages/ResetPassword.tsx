import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { formatApiErrors } from '../services/api'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const uid = params.get('uid') ?? ''
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (password !== confirm) return setError('Die Passwörter stimmen nicht überein.')
    setBusy(true)
    try {
      await api.post('/auth/password-reset/confirm/', {
        uid, token, new_password: password, new_password_confirm: confirm,
      })
      setDone(true)
    } catch (err) {
      setError(formatApiErrors(err, 'Das hat nicht geklappt.').join(' '))
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none'
  return (
    <div className="flex items-center justify-center min-h-[80vh] bg-paper">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card p-8">
        <h1 className="text-2xl font-extrabold mb-4 text-center text-ink">Neues Passwort</h1>
        {done ? (
          <>
            <p role="status" className="bg-wash text-ink p-3 rounded-xl mb-4 text-sm">Passwort geändert. Sie können sich jetzt anmelden.</p>
            <Link to="/login" className="block w-full text-center py-3 bg-accent text-white rounded-full font-bold">Zur Anmeldung</Link>
          </>
        ) : !uid || !token ? (
          <p role="alert" className="text-sm text-red-700">
            Dieser Link ist unvollständig. <Link to="/forgot-password" className="underline">Neuen Link anfordern</Link>
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="new-password" className="block text-sm font-medium text-ink/70 mb-1">Neues Passwort</label>
              <input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required className={input} />
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-sm font-medium text-ink/70 mb-1">Passwort wiederholen</label>
              <input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required className={input} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error} {error.includes('Link') && <Link to="/forgot-password" className="underline">Neuen Link anfordern</Link>}
              </p>
            )}
            <button disabled={busy || !password || !confirm}
              className="w-full py-3 bg-accent text-white rounded-full font-bold disabled:opacity-50">
              {busy ? 'Speichern...' : 'Passwort speichern'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
