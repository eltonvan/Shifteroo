import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const features = [
  {
    title: '100 % ArbZG-konform',
    desc: 'Automatische Warnung bei Ruhezeitverletzungen (< 11 Std.) und Pausenüberziehung (§ 4 ArbZG).',
    icon: '⚖️',
  },
  {
    title: 'Kiosk-Modus mit PIN',
    desc: 'Tablet-Stempeluhr am Eingang für minutengenaue Erfassung ohne Hardware-Kosten.',
    icon: '📱',
  },
  {
    title: 'DATEV & Lohnbuchhaltung',
    desc: 'Exportfertige Stundenzettel inklusive Nacht- und Feiertagszuschläge.',
    icon: '📊',
  },
  {
    title: 'Minijob-Radar',
    desc: 'Automatischer Alarm vor Überschreitung der gesetzlichen Entgeltgrenzen.',
    icon: '🛡️',
  },
]

export default function Landing() {
  const [showAuth, setShowAuth] = useState<'login' | 'register' | null>(null)
  const { login, register } = useAuth()
  const navigate = useNavigate()

  const [loginUser, setLoginUser] = useState('')
  const [loginPass, setLoginPass] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loading, setLoading] = useState(false)

  const [regData, setRegData] = useState({
    first_name: '', last_name: '', email: '', username: '',
    password: '', password_confirm: '',
  })
  const [regError, setRegError] = useState('')

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setLoginError('')
    try {
      await login(loginUser, loginPass)
      navigate('/dashboard')
    } catch {
      setLoginError('Ungültige Anmeldedaten.')
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setRegError('')
    try {
      await register(regData)
      navigate('/dashboard')
    } catch (err: any) {
      setRegError(err?.response?.data?.detail || Object.values(err?.response?.data || {}).join(', ') || 'Registrierung fehlgeschlagen.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-white to-green-50">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 max-w-7xl mx-auto">
        <div className="flex items-center gap-2">
          <div className="bg-green-600 text-white w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg">S</div>
          <span className="font-bold text-xl text-gray-900">Shifteroo</span>
        </div>
        <nav className="hidden md:flex items-center gap-8">
          <a href="#features" className="text-sm text-gray-600 hover:text-green-600">Funktionen</a>
          <a href="#pricing" className="text-sm text-gray-600 hover:text-green-600">Preise</a>
          <a href="#compliance" className="text-sm text-gray-600 hover:text-green-600">ArbZG-Rechtssicherheit</a>
          <button onClick={() => setShowAuth('login')} className="px-5 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700">
            Anmelden
          </button>
        </nav>
      </header>

      {/* Hero */}
      <section className="max-w-5xl mx-auto px-6 pt-20 pb-16 text-center">
        <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 leading-tight mb-6">
          Shifteroo: Rechtssichere Zeiterfassung{' '}
          <span className="text-green-600">& Schichtplanung</span>{' '}
          ohne Papierkram.
        </h1>
        <p className="text-lg text-gray-500 max-w-3xl mx-auto mb-10">
          Automatische ArbZG-Prüfung, Minijob-Überwachung (603 €-Grenze) und digitaler Dienstplan in einer
          intuitiven Plattform. Entwickelt für Schichtbetriebe in Deutschland.
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <button
            onClick={() => setShowAuth('register')}
            className="px-8 py-3.5 bg-green-600 text-white rounded-xl text-lg font-semibold hover:bg-green-700 shadow-lg shadow-green-200 transition-transform hover:scale-105"
          >
            Shifteroo 14 Tage kostenlos testen
          </button>
          <button
            onClick={() => { setLoginUser('manager'); setLoginPass('demo1234'); }}
            className="px-8 py-3.5 border-2 border-gray-300 text-gray-700 rounded-xl text-lg font-semibold hover:border-green-400 hover:text-green-600 transition-colors"
          >
            Live-Demo ansehen
          </button>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="max-w-6xl mx-auto px-6 py-16">
        <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">Alles, was Schichtbetriebe brauchen</h2>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((f) => (
            <div key={f.title} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
              <div className="text-3xl mb-4">{f.icon}</div>
              <h3 className="font-bold text-gray-900 mb-2">{f.title}</h3>
              <p className="text-sm text-gray-500">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Auth Modal */}
      {showAuth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowAuth(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8 mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex border-b mb-6">
              <button
                className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-colors ${showAuth === 'login' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-400'}`}
                onClick={() => setShowAuth('login')}
              >Anmelden</button>
              <button
                className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-colors ${showAuth === 'register' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-400'}`}
                onClick={() => setShowAuth('register')}
              >Registrieren</button>
            </div>

            {showAuth === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Benutzername</label>
                  <input type="text" value={loginUser} onChange={(e) => setLoginUser(e.target.value)} required
                    className="w-full border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Passwort</label>
                  <input type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} required
                    className="w-full border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
                {loginError && <p className="text-red-600 text-sm">{loginError}</p>}
                <button type="submit" disabled={loading}
                  className="w-full py-2.5 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50">
                  {loading ? 'Wird angemeldet...' : 'Anmelden'}
                </button>
                <div className="flex justify-center gap-3 pt-2">
                  <button type="button" className="flex items-center gap-2 px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50">
                    <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                    Mit Google
                  </button>
                  <button type="button" className="flex items-center gap-2 px-4 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50">
                    <svg className="w-4 h-4" viewBox="0 0 24 24"><path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.45 1.16-1.03 2.34-2.53 4.08zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
                    Mit Apple
                  </button>
                </div>
                <div className="pt-2 px-4 py-3 bg-gray-50 rounded-lg flex items-center gap-2 text-xs text-gray-400">
                  <input type="checkbox" className="rounded" /> Ich bin kein Roboter
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Vorname</label>
                    <input type="text" value={regData.first_name} onChange={(e) => setRegData({...regData, first_name: e.target.value})} required
                      className="w-full border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Nachname</label>
                    <input type="text" value={regData.last_name} onChange={(e) => setRegData({...regData, last_name: e.target.value})} required
                      className="w-full border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">E-Mail</label>
                  <input type="email" value={regData.email} onChange={(e) => setRegData({...regData, email: e.target.value})} required
                    className="w-full border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Benutzername</label>
                  <input type="text" value={regData.username} onChange={(e) => setRegData({...regData, username: e.target.value})} required
                    className="w-full border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Passwort</label>
                  <input type="password" value={regData.password} onChange={(e) => setRegData({...regData, password: e.target.value})} required
                    className="w-full border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Passwort bestätigen</label>
                  <input type="password" value={regData.password_confirm} onChange={(e) => setRegData({...regData, password_confirm: e.target.value})} required
                    className="w-full border rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
                {regError && <p className="text-red-600 text-sm">{regError}</p>}
                <button type="submit" disabled={loading}
                  className="w-full py-2.5 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50">
                  {loading ? 'Konto wird erstellt...' : 'Kostenlos registrieren'}
                </button>
                <div className="pt-2 px-4 py-3 bg-gray-50 rounded-lg flex items-center gap-2 text-xs text-gray-400">
                  <input type="checkbox" className="rounded" /> Ich bin kein Roboter
                </div>
              </form>
            )}

            <button onClick={() => setShowAuth(null)}
              className="mt-4 w-full text-sm text-gray-400 hover:text-gray-600">Schließen</button>
          </div>
        </div>
      )}
    </div>
  )
}