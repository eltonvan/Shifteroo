import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import SocialLogin from '../components/SocialLogin'

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await login(username, password)
      navigate('/dashboard')
    } catch (err: any) {
      setError(err.response?.data?.non_field_errors?.[0] || 'Anmeldung fehlgeschlagen')
    }
  }

  return (
    <div className="flex items-center justify-center min-h-[80vh] bg-paper">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card p-8">
        <div className="flex justify-center mb-6">
          <div className="bg-accent text-white w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-xl">S</div>
        </div>
        <h1 className="text-2xl font-extrabold mb-6 text-center text-ink">Anmelden</h1>
        {error && <div className="bg-red-50 text-red-600 p-3 rounded-xl mb-4 text-sm">{error}</div>}
        <SocialLogin onSuccess={() => navigate('/dashboard')} />
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-sm font-medium text-ink/70 mb-1">Benutzername oder E-Mail</label>
            <input id="login-username" type="text" autoCapitalize="none" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)}
              className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-ink/70 mb-1">Passwort</label>
            <input id="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
          </div>
          <button type="submit"
            className="w-full py-3 bg-accent text-white border border-accent hover:bg-ink rounded-full font-bold transition-all hover:scale-[1.02]">
            Anmelden
          </button>
          <p className="text-center text-sm">
            <Link to="/forgot-password" className="text-ink/60 hover:text-accent hover:underline">Passwort vergessen?</Link>
          </p>
        </form>
        <p className="text-center text-sm text-ink/50 mt-4">
          Kein Konto? <Link to="/register" className="text-accent hover:underline font-semibold">Registrieren</Link>
        </p>
      </div>
    </div>
  )
}