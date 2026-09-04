import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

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
    <div className="flex items-center justify-center min-h-[80vh] bg-lilac-50">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card p-8">
        <div className="flex justify-center mb-6">
          <div className="bg-lilac-800 text-white w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-xl">S</div>
        </div>
        <h1 className="text-2xl font-extrabold mb-6 text-center text-blackish">Anmelden</h1>
        {error && <div className="bg-red-50 text-red-600 p-3 rounded-xl mb-4 text-sm">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-username" className="block text-sm font-medium text-blackish/70 mb-1">Benutzername</label>
            <input id="login-username" type="text" value={username} onChange={(e) => setUsername(e.target.value)}
              className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" required />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-blackish/70 mb-1">Passwort</label>
            <input id="login-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" required />
          </div>
          <button type="submit"
            className="w-full py-3 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full font-bold transition-all hover:scale-[1.02]">
            Anmelden
          </button>
        </form>
        <p className="text-center text-sm text-blackish/50 mt-4">
          Kein Konto? <Link to="/register" className="text-lilac-800 hover:underline font-semibold">Registrieren</Link>
        </p>
      </div>
    </div>
  )
}