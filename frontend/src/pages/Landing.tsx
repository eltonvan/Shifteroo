import { useState } from 'react'
import { openCookieSettings } from '../components/CookieNotice'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import SocialLogin from '../components/SocialLogin'
import Captcha from '../components/Captcha'
import TermsConsent from '../components/TermsConsent'
import { ContractLinks } from '../components/LegalLayout'
import { usePublicConfig } from '../services/terms'

const FEATURES = [
  {
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
    title: 'Smarte Dienstplanung',
    desc: 'Plane die Woche per Drag-and-drop und veröffentliche sie, wenn sie steht. Überschneidungen und Schichten über 10 Stunden werden verhindert, geplante Wochenstunden siehst Du direkt je Person.',
    cta: 'Mehr zur Dienstplanung',
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    title: 'Digitale Zeiterfassung',
    desc: 'Stempeln am Tablet per PIN, auch wenn das Internet ausfällt, oder mit dem Smartphone am NFC-Tag im WLAN des Betriebs. Die Auswertung zeigt Verstöße bei Pausen, Ruhezeit und Höchstarbeitszeit.',
    cta: 'Mehr zur Zeiterfassung',
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 14l6-6m-5.5 1.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
      </svg>
    ),
    title: 'Lohnvorbereitung',
    desc: 'Stunden, Pausen und Bruttolohn je Mitarbeiter als CSV-Datei für Dein Steuerbüro. Die Minijob-Übersicht warnt, bevor jemand die Verdienstgrenze erreicht.',
    cta: 'Mehr zur Lohnabrechnung',
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    title: 'Team & Nachweise',
    desc: 'Rollen für Inhaber, Schichtleitung und Mitarbeiter, Aufgabenlisten für den Schichtalltag. Jede Korrektur an einer Arbeitszeit wird mit Grund, Person und Zeitpunkt festgehalten.',
    cta: 'Mehr zu Team & Nachweisen',
  },
]

// Net prices per active employee and month. Keep in step with legal-texts/leistungsbeschreibung-und-preise.md.
const PRICES = [
  { label: '1. bis 24. Mitarbeiter', firstYear: '1,95 €', regular: '3,90 €' },
  { label: 'ab dem 25. Mitarbeiter', firstYear: '1,60 €', regular: '3,20 €' },
]

const FAQS = [
  {
    q: 'Hilft Shifteroo bei der Pflicht zur Arbeitszeiterfassung?',
    a: 'Ja. Shifteroo erfasst Beginn, Ende und Pausen der täglichen Arbeitszeit und hält Korrekturen nachvollziehbar fest. Die Auswertung weist auf fehlende Pausen (§ 4 ArbZG), zu lange Arbeitstage (§ 3 ArbZG) und zu kurze Ruhezeiten (§ 5 ArbZG) hin. Für die Einhaltung der Regeln bleibt Dein Betrieb verantwortlich.',
  },
  {
    q: 'Wie kommen die Stunden zu meinem Steuerbüro?',
    a: 'Du exportierst Stunden, Pausen und Bruttolohn je Mitarbeiter für den gewünschten Zeitraum als CSV-Datei. Einen DATEV-Export gibt es derzeit noch nicht.',
  },
  {
    q: 'Was passiert nach der Testphase?',
    a: 'Nichts automatisch. Du gibst für den Test keine Zahlungsdaten an, und er geht nicht von selbst in ein bezahltes Abo über.',
  },
  {
    q: 'Bekomme ich meine Daten wieder heraus?',
    a: 'Ja. Als Inhaber lädst Du jederzeit alle Daten Deines Betriebs als CSV und JSON herunter, ohne Aufpreis.',
  },
]

export default function Landing() {
  const [showAuth, setShowAuth] = useState<'login' | 'register' | null>(null)
  const billingLive = usePublicConfig()?.billing_live
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [emailLead, setEmailLead] = useState('')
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
  const [captcha, setCaptcha] = useState('')
  const [accepted, setAccepted] = useState(false)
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
      await register({ ...regData, turnstile_token: captcha, accept_terms: accepted })
      navigate('/dashboard')
    } catch (err: any) {
      setRegError(
        err?.response?.data?.detail ||
          Object.values(err?.response?.data || {}).flat().join(', ') ||
          'Registrierung fehlgeschlagen.',
      )
    } finally {
      setLoading(false)
    }
  }

  function openRegisterWithEmail() {
    if (emailLead) {
      setRegData((d) => ({ ...d, email: emailLead, username: emailLead.split('@')[0] || '' }))
    }
    setShowAuth('register')
  }

  return (
    <div className="min-h-screen bg-paper overflow-x-clip font-sans">
      {/* Navbar */}
      <header className="fixed top-0 z-50 w-full bg-paper/90 backdrop-blur-md border-b border-hairline/60">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2.5 shrink-0">
            <img src="/logo-horizontal.png" alt="Shifteroo" className="h-9 w-auto" />
          </a>
          <nav className="hidden lg:flex items-center gap-8">
            <a href="#features" className="text-sm font-medium text-ink/60 hover:text-accent transition-colors">Funktionen</a>
            <a href="#preise" className="text-sm font-medium text-ink/60 hover:text-accent transition-colors">Preise</a>
            <a href="#faq" className="text-sm font-medium text-ink/60 hover:text-accent transition-colors">Fragen</a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowAuth('login')}
              className="text-sm font-semibold text-ink/70 hover:text-accent px-3 py-2 transition-colors"
            >
              Anmelden
            </button>
            <button
              type="button"
              onClick={() => setShowAuth('register')}
              className="px-4 sm:px-5 py-2.5 bg-accent text-white rounded-full text-sm font-semibold hover:bg-ink transition-all hover:scale-[1.02]"
            >
              Kostenlos testen
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative pt-28 sm:pt-36 pb-16 sm:pb-24 px-5 sm:px-6">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wider bg-wash text-accent mb-6 border border-hairline">
            Für Schichtbetriebe in Deutschland
          </span>
          <p className="text-sm font-bold text-terracotta tracking-widest uppercase mb-3">Planen. Erfassen. Abrechnen.</p>
          <h1 className="font-serif text-4xl sm:text-5xl md:text-[3.5rem] font-medium text-ink leading-[1.08] mb-5 tracking-tightest">
            Einfache <em className="italic text-accent">Zeiterfassung</em>,{' '}<br className="hidden sm:block" />
            gemacht für Dein Team.
          </h1>
          <p className="text-base sm:text-lg text-ink/60 max-w-2xl mx-auto mb-8 leading-relaxed">
            Dienstplanung, Zeiterfassung und Lohnvorbereitung an einem Ort.
            Schluss mit Excel und Zettelwirtschaft.
          </p>

          <form
            className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto mb-4"
            onSubmit={(e) => {
              e.preventDefault()
              openRegisterWithEmail()
            }}
          >
            <input
              type="email"
              value={emailLead}
              onChange={(e) => setEmailLead(e.target.value)}
              placeholder="deine@firma.de"
              className="flex-1 border border-hairline rounded-full px-5 py-3.5 text-sm bg-white focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none shadow-card"
              required
            />
            <button
              type="submit"
              className="px-7 py-3.5 bg-accent text-white border border-accent hover:bg-ink rounded-full text-sm font-bold transition-all hover:scale-[1.02] shrink-0"
            >
              Kostenlos starten
            </button>
          </form>
          <p className="text-xs text-ink/45 mb-10">
            Keine Kreditkarte nötig · Gehostet in Deutschland
          </p>
        </div>
      </section>

      {/* Feature pillars */}
      <section id="features" className="relative py-16 sm:py-20 bg-gradient-to-b from-wash to-hairline">
        <div className="absolute bottom-0 left-0 h-24 w-full bg-gradient-to-b from-transparent to-paper pointer-events-none" />
        <div className="max-w-6xl mx-auto px-5 sm:px-6 relative z-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-ink mb-3 tracking-tight">
            Alles in einem System.
          </h2>
          <p className="text-center text-ink/50 mb-12 max-w-xl mx-auto text-sm sm:text-base">
            Vom Schichtplan bis zur Stundenliste fürs Steuerbüro. Alle hier genannten Funktionen sind im Preis enthalten.
          </p>
          <div className="grid sm:grid-cols-2 gap-5 lg:gap-6">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="bg-white rounded-3xl p-6 sm:p-7 shadow-card hover:shadow-cardHover transition-shadow border border-white/80 flex flex-col"
              >
                <div className="w-12 h-12 rounded-2xl bg-paper text-accent flex items-center justify-center mb-4">
                  {f.icon}
                </div>
                <h3 className="font-extrabold text-ink text-lg mb-2">{f.title}</h3>
                <p className="text-sm text-ink/55 leading-relaxed flex-1 mb-4">{f.desc}</p>
                <button
                  type="button"
                  onClick={() => setShowAuth('register')}
                  className="text-sm font-semibold text-accent hover:text-ink text-left"
                >
                  {f.cta} →
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section id="preise" className="py-16 sm:py-20 px-5 sm:px-6 bg-gradient-to-b from-wash/80 to-paper">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-ink mb-4 tracking-tight">
            Fair und transparent
          </h2>
          <p className="text-ink/55 mb-8 leading-relaxed">
            30 Tage kostenlos testen, danach im ersten Jahr zum halben Preis. Monatlich kündbar.
          </p>
          <div className="mb-4 overflow-x-auto rounded-3xl border border-hairline bg-white p-5 shadow-card">
            <table className="w-full text-left text-sm">
              <thead className="text-ink/50">
                <tr>
                  <th className="py-2 pr-4 font-medium">Pro aktivem Mitarbeiter und Monat</th>
                  <th className="py-2 pr-4 font-medium">12 Monate lang</th>
                  <th className="py-2 font-medium">Danach</th>
                </tr>
              </thead>
              <tbody>
                {PRICES.map((p) => (
                  <tr key={p.label} className="border-t border-hairline">
                    <td className="py-3 pr-4 text-ink/70">{p.label}</td>
                    <td className="py-3 pr-4 text-lg font-extrabold text-accent">{p.firstYear}</td>
                    <td className="py-3 font-semibold text-ink">{p.regular}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mb-8 text-xs leading-relaxed text-ink/50">
            Preise zuzüglich 19 % USt., Mindestabnahme 5 Mitarbeiter. Der halbe Preis gilt für Neukunden, die bis zum
            31.12.2027 bestellen, für die ersten 12 bezahlten Monate. {billingLive
              ? 'Die 30-tägige Testphase endet automatisch.'
              : 'Die kostenpflichtige Buchung ist noch nicht freigeschaltet; bis dahin entstehen keine Kosten.'}{' '}
            Angebot nur für Unternehmen.
          </p>
          <button
            type="button"
            onClick={() => setShowAuth('register')}
            className="px-8 py-3.5 bg-accent text-white rounded-full text-base font-bold hover:bg-ink transition-all hover:scale-[1.02]"
          >
            Kostenlos starten
          </button>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16 sm:py-20 px-5 sm:px-6 bg-paper">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-ink mb-10 tracking-tight">
            Häufig gestellte Fragen
          </h2>
          <div className="space-y-3">
            {FAQS.map((item, i) => {
              const open = openFaq === i
              return (
                <div
                  key={item.q}
                  className="bg-white rounded-2xl border border-hairline shadow-card overflow-hidden"
                >
                  <button
                    type="button"
                    className="w-full flex items-start justify-between gap-4 px-5 py-4 text-left"
                    onClick={() => setOpenFaq(open ? null : i)}
                    aria-expanded={open}
                  >
                    <span className="font-bold text-ink text-sm sm:text-base pr-2">{item.q}</span>
                    <span
                      className={`text-terracotta shrink-0 transition-transform text-lg leading-none ${open ? 'rotate-45' : ''}`}
                    >
                      +
                    </span>
                  </button>
                  {open && (
                    <div className="px-5 pb-5 text-sm text-ink/60 leading-relaxed border-t border-paper pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-16 sm:py-20 px-5 sm:px-6">
        <div className="max-w-3xl mx-auto bg-accent rounded-4xl p-8 sm:p-12 text-center shadow-soft">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white mb-3 tracking-tight">
            30 Tage kostenlos. Alle Funktionen.
          </h2>
          <p className="text-white/80 mb-8 text-sm sm:text-base">
            Keine Kreditkarte · Endet automatisch · Gehostet in Deutschland
          </p>
          <button
            type="button"
            onClick={() => setShowAuth('register')}
            className="px-8 py-3.5 bg-white text-accent hover:bg-wash rounded-full text-base font-bold transition-all hover:scale-[1.02] inline-block"
          >
            Jetzt Shifteroo starten
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-hairline/90 border-t border-hairline/40 pt-14 pb-10 px-5 sm:px-6">
        <div className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <img src="/logo-horizontal.png" alt="Shifteroo" className="h-8 w-auto" />
            </div>
            <p className="text-sm text-ink/50 leading-relaxed">
              Planen. Erfassen. Abrechnen. Für Cafés, Einzelhandel, Salons und Handwerk.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-accent mb-3">Produkt</p>
            <ul className="space-y-2 text-sm text-ink/55">
              <li><a href="#features" className="hover:text-accent">Funktionen</a></li>
              <li><a href="#preise" className="hover:text-accent">Preise</a></li>
              <li><a href="#faq" className="hover:text-accent">Fragen</a></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-accent mb-3">Rechtliches</p>
            <ul className="space-y-2 text-sm text-ink/55">
              <li><Link to="/impressum" className="hover:text-accent">Impressum</Link></li>
              <li><Link to="/datenschutz" className="hover:text-accent">Datenschutz</Link></li>
              <li><button type="button" onClick={openCookieSettings} className="hover:text-accent">Cookie-Einstellungen</button></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-accent mb-3">Sicherheit</p>
            <p className="text-sm text-ink/55 leading-relaxed">
              Gehostet in Deutschland<br />
              Keine Werbe- oder Analyse-Cookies
            </p>
          </div>
        </div>
        <div className="max-w-6xl mx-auto flex flex-wrap justify-between gap-3 pt-6 border-t border-hairline/50 text-xs text-terracotta">
          <p>© {new Date().getFullYear()} Shifteroo. Made in Berlin.</p>
          <nav className="flex flex-wrap gap-x-4 gap-y-1"><ContractLinks /></nav>
        </div>
      </footer>

      {/* Auth Modal */}
      {showAuth && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-pill/70 backdrop-blur-sm p-4"
          onClick={() => setShowAuth(null)}
        >
          <div
            className="bg-white rounded-4xl shadow-soft w-full max-w-md p-7 sm:p-8 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex mb-6 gap-1 bg-paper rounded-full p-1">
              <button
                type="button"
                className={`flex-1 py-2 text-sm font-semibold rounded-full transition-all ${showAuth === 'login' ? 'bg-white text-accent shadow-sm' : 'text-muted hover:text-terracotta'}`}
                onClick={() => setShowAuth('login')}
              >
                Anmelden
              </button>
              <button
                type="button"
                className={`flex-1 py-2 text-sm font-semibold rounded-full transition-all ${showAuth === 'register' ? 'bg-white text-accent shadow-sm' : 'text-muted hover:text-terracotta'}`}
                onClick={() => setShowAuth('register')}
              >
                Registrieren
              </button>
            </div>

            <SocialLogin onSuccess={() => navigate('/dashboard')} acceptTerms={showAuth === 'register' && accepted} />

            {showAuth === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-ink/70 mb-1">Benutzername</label>
                  <input
                    type="text"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    required
                    className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink/70 mb-1">Passwort</label>
                  <input
                    type="password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    required
                    className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none"
                  />
                </div>
                {loginError && <p className="text-red-500 text-sm">{loginError}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-accent text-white border border-accent hover:bg-ink rounded-full font-bold transition-all disabled:opacity-50"
                >
                  {loading ? 'Wird angemeldet...' : 'Anmelden'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-ink/70 mb-1">Vorname</label>
                    <input
                      type="text"
                      value={regData.first_name}
                      onChange={(e) => setRegData({ ...regData, first_name: e.target.value })}
                      required
                      className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink/70 mb-1">Nachname</label>
                    <input
                      type="text"
                      value={regData.last_name}
                      onChange={(e) => setRegData({ ...regData, last_name: e.target.value })}
                      required
                      className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink/70 mb-1">E-Mail</label>
                  <input
                    type="email"
                    value={regData.email}
                    onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                    required
                    className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-ink/70 mb-1">Benutzername</label>
                  <input
                    type="text"
                    value={regData.username}
                    onChange={(e) => setRegData({ ...regData, username: e.target.value })}
                    required
                    className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-ink/70 mb-1">Passwort</label>
                    <input
                      type="password"
                      value={regData.password}
                      onChange={(e) => setRegData({ ...regData, password: e.target.value })}
                      required
                      className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-ink/70 mb-1">Bestätigen</label>
                    <input
                      type="password"
                      value={regData.password_confirm}
                      onChange={(e) => setRegData({ ...regData, password_confirm: e.target.value })}
                      required
                      className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none"
                    />
                  </div>
                </div>
                {regError && <p className="text-red-500 text-sm">{regError}</p>}
                <Captcha onToken={setCaptcha} />
                <TermsConsent accepted={accepted} onChange={setAccepted} />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-accent text-white border border-accent hover:bg-ink rounded-full font-bold transition-all disabled:opacity-50"
                >
                  {loading ? 'Konto wird erstellt...' : 'Kostenlos registrieren'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => setShowAuth(null)}
              className="mt-4 w-full text-sm text-muted hover:text-terracotta"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
