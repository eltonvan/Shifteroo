import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import SocialLogin from '../components/SocialLogin'
import Captcha from '../components/Captcha'

export default function Register() {
  const [form, setForm] = useState({
    username: '', email: '', first_name: '', last_name: '',
    password: '', password_confirm: '',
  })
  const [error, setError] = useState('')
  const [captcha, setCaptcha] = useState('')
  const { register } = useAuth()
  const navigate = useNavigate()

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (form.password !== form.password_confirm) {
      setError('Passworter stimmen nicht uberein')
      return
    }
    try {
      await register({ ...form, turnstile_token: captcha })
      navigate('/dashboard')
    } catch (err: any) {
      const msg = err.response?.data
      setError(typeof msg === 'string' ? msg : Object.values(msg || {}).flat().join(', ') || 'Registrierung fehlgeschlagen')
    }
  }

  return (
    <div className="flex items-center justify-center min-h-[80vh] bg-paper">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card p-8">
        <div className="flex justify-center mb-6">
          <img src="/logo-horizontal.png" alt="Shifteroo" className="h-10 w-auto" />
        </div>
        <h1 className="text-2xl font-extrabold mb-6 text-center text-ink">Registrieren</h1>
        {error && <div className="bg-red-50 text-red-600 p-3 rounded-xl mb-4 text-sm">{error}</div>}
        <SocialLogin onSuccess={() => navigate('/dashboard')} />
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-first-name" className="block text-sm font-medium text-ink/70 mb-1">Vorname</label>
              <input id="reg-first-name" type="text" name="first_name" value={form.first_name} onChange={handleChange}
                className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
            </div>
            <div>
              <label htmlFor="reg-last-name" className="block text-sm font-medium text-ink/70 mb-1">Nachname</label>
              <input id="reg-last-name" type="text" name="last_name" value={form.last_name} onChange={handleChange}
                className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
            </div>
          </div>
          <div>
            <label htmlFor="reg-username" className="block text-sm font-medium text-ink/70 mb-1">Benutzername</label>
            <input id="reg-username" type="text" name="username" value={form.username} onChange={handleChange}
              className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
          </div>
          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium text-ink/70 mb-1">E-Mail</label>
            <input id="reg-email" type="email" name="email" value={form.email} onChange={handleChange}
              className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
          </div>
          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-ink/70 mb-1">Passwort</label>
            <input id="reg-password" type="password" name="password" value={form.password} onChange={handleChange}
              className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
          </div>
          <div>
            <label htmlFor="reg-password-confirm" className="block text-sm font-medium text-ink/70 mb-1">Passwort bestatigen</label>
            <input id="reg-password-confirm" type="password" name="password_confirm" value={form.password_confirm} onChange={handleChange}
              className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
          </div>
          <Captcha onToken={setCaptcha} />
          <p className="text-xs text-ink/50">
            Mit der Registrierung bestätigen Sie, dass Sie die <Link to="/datenschutz" className="underline hover:text-accent">Datenschutzerklärung</Link> zur
            Kenntnis genommen haben.
          </p>
          <button type="submit"
            className="w-full py-3 bg-accent text-white border border-accent hover:bg-ink rounded-full font-bold transition-all hover:scale-[1.02]">
            Registrieren
          </button>
        </form>
        <p className="text-center text-sm text-ink/50 mt-4">
          Bereits registriert? <Link to="/login" className="text-accent hover:underline font-semibold">Anmelden</Link>
        </p>
      </div>
    </div>
  )
}