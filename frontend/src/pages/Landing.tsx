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
    desc: 'Automatischer Alarm vor Überschreitung der gesetzlichen Entgeltgrenzen (603 €).',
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
    setLoading(true); setLoginError('')
    try { await login(loginUser, loginPass); navigate('/dashboard') }
    catch { setLoginError('Ungültige Anmeldedaten.') }
    finally { setLoading(false) }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true); setRegError('')
    try { await register(regData); navigate('/dashboard') }
    catch (err: any) { setRegError(err?.response?.data?.detail || Object.values(err?.response?.data || {}).flat().join(', ') || 'Registrierung fehlgeschlagen.') }
    finally { setLoading(false) }
  }

  return (
    <div className="min-h-screen bg-lilac-50 overflow-x-clip">
      {/* Header */}
      <header className="fixed top-0 z-50 w-full">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-lilac-800 text-white w-10 h-10 rounded-2xl flex items-center justify-center font-extrabold text-lg">S</div>
            <span className="font-extrabold text-xl text-blackish tracking-tight">Shifteroo</span>
          </div>
          <nav className="hidden md:flex items-center gap-8">
            <a href="#features" className="text-sm font-medium text-lilac-500 hover:text-lilac-800 transition-colors">Funktionen</a>
            <a href="#compliance" className="text-sm font-medium text-lilac-500 hover:text-lilac-800 transition-colors">ArbZG</a>
            <button onClick={() => setShowAuth('login')}
              className="px-5 py-2.5 bg-lilac-800 text-white rounded-full text-sm font-semibold hover:bg-lilac-900 transition-all hover:scale-105">
              Anmelden
            </button>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 px-6">
        <div className="max-w-5xl mx-auto text-center">
          <h1 className="text-5xl md:text-6xl font-extrabold text-blackish leading-tight mb-6">
            Rechtssichere Zeiterfassung{' '}
            <span className="text-lilac-500">& Schichtplanung</span>{' '}
            ohne Papierkram.
          </h1>
          <p className="text-lg text-blackish/60 max-w-2xl mx-auto mb-10 leading-relaxed">
            Automatische ArbZG-Prüfung, Minijob-Überwachung und digitaler Dienstplan in einer
            intuitiven Plattform. Entwickelt für Schichtbetriebe in Deutschland.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <button onClick={() => setShowAuth('register')}
              className="px-8 py-3.5 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full text-lg font-bold transition-all hover:scale-105">
              14 Tage kostenlos testen
            </button>
            <button onClick={() => { setLoginUser('manager'); setLoginPass('demo1234') }}
              className="px-8 py-3.5 bg-lilac-800 text-white border-4 border-lilac-800 hover:bg-lilac-900 hover:border-lilac-900 rounded-full text-lg font-bold transition-all hover:scale-105">
              Live-Demo ansehen
            </button>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="relative overflow-x-clip py-20 bg-gradient-to-b from-lilac-100 to-lilac-200 to-57%">
        <div className="absolute bottom-0 left-0 h-32 w-full bg-gradient-to-b from-lilac-50/0 to-lilac-50/100" />
        <div className="max-w-6xl mx-auto px-6 relative z-10">
          <h2 className="text-3xl font-extrabold text-center text-blackish mb-12">Alles, was Schichtbetriebe brauchen</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f) => (
              <div key={f.title} className="bg-white rounded-3xl p-6 shadow-card hover:shadow-card-hover transition-shadow">
                <div className="text-3xl mb-4">{f.icon}</div>
                <h3 className="font-bold text-blackish mb-2">{f.title}</h3>
                <p className="text-sm text-blackish/50 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Compliance / Trust Section */}
      <section id="compliance" className="py-20 px-6 bg-lilac-50">
        <div className="max-w-4xl mx-auto text-center">
          <span className="tag inline-block rounded-full px-4 py-1 text-xs font-semibold uppercase tracking-wider bg-lilac-100 text-lilac-800 mb-4">ArbZG-Rechtssicherheit</span>
          <h2 className="text-3xl font-extrabold text-blackish mb-6">Kein Papierkrieg mehr mit dem Zoll</h2>
          <p className="text-blackish/60 leading-relaxed mb-8 max-w-2xl mx-auto">
            Shifteroo prüft jede Schicht automatisch gegen das Arbeitszeitgesetz.
            Ruhezeitverletzungen, Pausendefizite und Überschreitungen der Tageshöchstarbeitszeit
            werden in Echtzeit erkannt — bevor die Gewerbeaufsicht anklopft.
          </p>
          <div className="flex flex-wrap justify-center gap-6 mt-8">
            {[
              { value: '§ 3 ArbZG', label: '10h Tageshöchstdauer' },
              { value: '§ 4 ArbZG', label: '30/45 Min Pausen' },
              { value: '§ 5 ArbZG', label: '11h Ruhezeit' },
              { value: '§ 8 MiLoG', label: 'Mindestlohn-Prüfung' },
            ].map((item) => (
              <div key={item.value} className="bg-white rounded-2xl px-6 py-4 shadow-card text-center min-w-[160px]">
                <p className="text-lilac-800 font-extrabold text-lg">{item.value}</p>
                <p className="text-xs text-blackish/50 mt-1">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="py-20 px-6">
        <div className="max-w-3xl mx-auto bg-lilac-800 rounded-4xl p-10 text-center shadow-banner">
          <h2 className="text-3xl font-extrabold text-white mb-4">Bereit für stressfreie Schichtplanung?</h2>
          <p className="text-lilac-200 mb-8">14 Tage kostenlos testen. Keine Kreditkarte erforderlich.</p>
          <button onClick={() => setShowAuth('register')}
            className="px-8 py-3.5 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full text-lg font-bold transition-all hover:scale-105 inline-block">
            Jetzt Shifteroo starten
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-lilac-200 py-12 px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="bg-lilac-800 text-white w-8 h-8 rounded-xl flex items-center justify-center font-extrabold text-sm">S</div>
            <span className="font-extrabold text-blackish">Shifteroo</span>
          </div>
          <p className="text-sm text-lilac-500">© {new Date().getFullYear()} Shifteroo. Made in Berlin.</p>
        </div>
      </footer>

      {/* Auth Modal */}
      {showAuth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-lilac-300/70 backdrop-blur-sm" onClick={() => setShowAuth(null)}>
          <div className="bg-white rounded-4xl shadow-banner w-full max-w-md p-8 mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex mb-6 gap-1 bg-lilac-50 rounded-full p-1">
              <button
                className={`flex-1 py-2 text-sm font-semibold rounded-full transition-all ${showAuth === 'login' ? 'bg-white text-lilac-800 shadow-sm' : 'text-lilac-400 hover:text-lilac-500'}`}
                onClick={() => setShowAuth('login')}
              >Anmelden</button>
              <button
                className={`flex-1 py-2 text-sm font-semibold rounded-full transition-all ${showAuth === 'register' ? 'bg-white text-lilac-800 shadow-sm' : 'text-lilac-400 hover:text-lilac-500'}`}
                onClick={() => setShowAuth('register')}
              >Registrieren</button>
            </div>

            {showAuth === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blackish/70 mb-1">Benutzername</label>
                  <input type="text" value={loginUser} onChange={(e) => setLoginUser(e.target.value)} required
                    className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blackish/70 mb-1">Passwort</label>
                  <input type="password" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} required
                    className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" />
                </div>
                {loginError && <p className="text-red-500 text-sm">{loginError}</p>}
                <button type="submit" disabled={loading}
                  className="w-full py-3 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full font-bold transition-all hover:scale-[1.02] disabled:opacity-50">
                  {loading ? 'Wird angemeldet...' : 'Anmelden'}
                </button>
                <div className="flex justify-center gap-3 pt-2">
                  <button type="button" className="flex items-center gap-2 px-4 py-2 border border-lilac-200 rounded-full text-sm text-blackish/60 hover:bg-lilac-50 transition-colors">
                    <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                    Google
                  </button>
                  <button type="button" className="flex items-center gap-2 px-4 py-2 border border-lilac-200 rounded-full text-sm text-blackish/60 hover:bg-lilac-50 transition-colors">
                    <svg className="w-4 h-4" viewBox="0 0 24 24"><path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.45 1.16-1.03 2.34-2.53 4.08zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
                    Apple
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-blackish/70 mb-1">Vorname</label>
                    <input type="text" value={regData.first_name} onChange={(e) => setRegData({...regData, first_name: e.target.value})} required
                      className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blackish/70 mb-1">Nachname</label>
                    <input type="text" value={regData.last_name} onChange={(e) => setRegData({...regData, last_name: e.target.value})} required
                      className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-blackish/70 mb-1">E-Mail</label>
                  <input type="email" value={regData.email} onChange={(e) => setRegData({...regData, email: e.target.value})} required
                    className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blackish/70 mb-1">Benutzername</label>
                  <input type="text" value={regData.username} onChange={(e) => setRegData({...regData, username: e.target.value})} required
                    className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-blackish/70 mb-1">Passwort</label>
                    <input type="password" value={regData.password} onChange={(e) => setRegData({...regData, password: e.target.value})} required
                      className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blackish/70 mb-1">Bestätigen</label>
                    <input type="password" value={regData.password_confirm} onChange={(e) => setRegData({...regData, password_confirm: e.target.value})} required
                      className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none transition-colors" />
                  </div>
                </div>
                {regError && <p className="text-red-500 text-sm">{regError}</p>}
                <button type="submit" disabled={loading}
                  className="w-full py-3 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full font-bold transition-all hover:scale-[1.02] disabled:opacity-50">
                  {loading ? 'Konto wird erstellt...' : 'Kostenlos registrieren'}
                </button>
              </form>
            )}

            <button onClick={() => setShowAuth(null)}
              className="mt-4 w-full text-sm text-lilac-400 hover:text-lilac-500 transition-colors">Schließen</button>
          </div>
        </div>
      )}
    </div>
  )
}