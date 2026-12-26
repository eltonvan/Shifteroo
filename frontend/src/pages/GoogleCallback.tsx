import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { formatApiErrors } from '../services/api'
import { finishGoogle } from '../services/google'

const FAILED = 'Google-Anmeldung fehlgeschlagen. Bitte noch einmal versuchen.'

/** Where Google sends people back to. */
export default function GoogleCallback() {
  const { loginWithGoogle, linkGoogle } = useAuth()
  const navigate = useNavigate()
  const started = useRef(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [linkToken, setLinkToken] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const done = () => navigate('/dashboard', { replace: true })

  useEffect(() => {
    // The code works once; React runs effects twice in development.
    if (started.current) return
    started.current = true
    const back = finishGoogle(window.location.search)
    window.history.replaceState(window.history.state, '', window.location.pathname)
    if (back === 'cancelled') { navigate('/login', { replace: true }); return }
    if (!back) { setError(FAILED); return }
    loginWithGoogle(back).then(done).catch((err) => {
      setCode(err?.response?.data?.code ?? '')
      setLinkToken(err?.response?.data?.link_token ?? '')
      setError(formatApiErrors(err, FAILED).join(' · '))
    })
  }, [])

  const connect = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await linkGoogle(linkToken, password)
      done()
    } catch (err: any) {
      // After ten minutes the connection attempt is void: back to the start.
      if (err?.response?.data?.code && err.response.data.code !== 'wrong_password') setLinkToken('')
      setError(formatApiErrors(err, FAILED).join(' · '))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center justify-center min-h-[80vh] bg-paper p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card p-8">
        <div className="flex justify-center mb-6">
          <img src="/logo-horizontal.png" alt="Shifteroo" className="h-10 w-auto" />
        </div>
        <h1 className="text-2xl font-extrabold mb-6 text-center text-ink">
          {linkToken ? 'Google verbinden' : 'Anmeldung mit Google'}
        </h1>
        {!error && <p className="text-center text-sm text-ink/60">Einen Moment bitte ...</p>}
        {error && <p role="alert" className="bg-paper text-ink p-3 rounded-xl mb-4 text-sm">{error}</p>}
        {linkToken && (
          <form onSubmit={connect} className="space-y-4">
            <div>
              <label htmlFor="link-password" className="block text-sm font-medium text-ink/70 mb-1">Passwort</label>
              <input id="link-password" type="password" autoComplete="current-password" required autoFocus
                value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none" />
            </div>
            <button type="submit" disabled={busy}
              className="w-full py-3 bg-accent text-white border border-accent hover:bg-ink rounded-full font-bold disabled:opacity-60">
              Verbinden und anmelden
            </button>
          </form>
        )}
        {error && (
          <p className="text-center text-sm mt-4 space-x-4">
            {(code === 'no_account' || code === 'terms') && (
              <Link to="/register" className="text-accent hover:underline font-semibold">Registrieren</Link>
            )}
            <Link to="/login" className="text-accent hover:underline font-semibold">Zur Anmeldung</Link>
            {(linkToken || code === 'use_password') && (
              <Link to="/forgot-password" className="text-ink/60 hover:text-accent hover:underline">Passwort vergessen?</Link>
            )}
          </p>
        )}
      </div>
    </div>
  )
}
