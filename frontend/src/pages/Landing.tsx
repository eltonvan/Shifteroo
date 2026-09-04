import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const FEATURES = [
  {
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
    title: 'Smarte Dienstplanung',
    desc: 'Schichtpläne, die sich fast von selbst schreiben. Erstelle Wochenpläne in Minuten statt Stunden. Verfügbarkeiten, Minijob-Grenzen und gesetzliche Ruhezeiten (11 Std.) werden automatisch geprüft — per Drag-and-drop.',
    cta: 'Mehr zur Dienstplanung',
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    title: 'Digitale Zeiterfassung',
    desc: '100 % BAG- & ArbZG-konform. Stempeln per Smartphone, PIN-Kiosk oder Geofencing. Pausen (§ 4 ArbZG), 10-Stunden-Höchstgrenze und 11-stündige Ruhezeit werden in Echtzeit dokumentiert und geprüft.',
    cta: 'Mehr zur Zeiterfassung',
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 14l6-6m-5.5 1.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
      </svg>
    ),
    title: 'Lohnvorbereitung & DATEV',
    desc: 'Vom Stundenzettel zum Steuerberater in 60 Sekunden. Nacht-, Sonn- und Feiertagszuschläge (SFN) werden automatisch berechnet. Export im DATEV-Format oder als CSV — fertig für die Lohnbuchhaltung.',
    cta: 'Mehr zur Lohnabrechnung',
  },
  {
    icon: (
      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    title: 'HR, Urlaub & Team',
    desc: 'Krankmeldungen (eAU), Urlaubsanträge und Onboarding an einem Ort. Schichttausche ohne private WhatsApp-Gruppen — datenschutzkonform und transparent. Neue Mitarbeiter in Minuten onboarden.',
    cta: 'Mehr zu HR & Kommunikation',
  },
]

const STATS = [
  { value: '18 Std.', label: 'monatlich gespart an Admin- & Planungszeit' },
  { value: '100 %', label: 'BAG- & ArbZG-konform — Pausen & Ruhezeiten' },
  { value: '92 %', label: 'Zufriedenheit der Mitarbeitenden mit der App' },
]

const TESTIMONIALS = [
  {
    quote:
      'Früher habe ich jeden Sonntag 4 Stunden Dienstpläne geschrieben und Schichttausche via WhatsApp hinterhergejagt. Heute mache ich das in 20 Minuten. Besonders die automatische Pausenkontrolle nimmt mir riesige rechtliche Sorgen ab.',
    name: 'Marcella Weber',
    role: 'Inhaberin, Café & Rösterei Neukölln, Berlin',
    initials: 'MW',
  },
  {
    quote:
      'Die Übergabe an unser Steuerbüro war früher ein Albtraum aus handschriftlichen Zetteln. Jetzt laden wir am Monatsende einfach die DATEV-Datei hoch. Unser Steuerberater liebt es genauso wie wir.',
    name: 'Florian Huber',
    role: 'Geschäftsführer, Huber Friseure & Barber, München',
    initials: 'FH',
  },
]

const FAQS = [
  {
    q: 'Ist die Zeiterfassung wirklich 100 % BAG- und ArbZG-konform?',
    a: 'Ja. Das Bundesarbeitsgericht (BAG) verpflichtet Arbeitgeber zur systematischen Erfassung von Beginn, Ende und Dauer der täglichen Arbeitszeit. Shifteroo erfasst Zeiten manipulationssicher, weist auf gesetzliche Mindestpausen (nach § 4 ArbZG) hin und warnt bei Überschreitung der maximalen Arbeitszeit von 10 Stunden oder Unterschreitung der 11-stündigen Ruhezeit (§ 5 ArbZG). Bei Betriebsprüfungen hast Du alle Nachweise auf Knopfdruck.',
  },
  {
    q: 'Wie funktioniert die Übergabe an mein Steuerbüro oder DATEV?',
    a: 'Mit einem Klick. Alle genehmigten Stunden, Abwesenheiten (Urlaub, Krankheit) und relevanten Zuschläge (Nacht, Sonn- und Feiertag) werden automatisch aufbereitet. Du exportierst eine standardisierte Datei im DATEV LODAS- oder Lohn-und-Gehalt-Format, die Deine Kanzlei direkt ohne manuelle Nacharbeit einlesen kann. Zusätzlich führen wir eine Minijob-Warnliste für die 603-€-Grenze.',
  },
  {
    q: 'Gibt es einen kostenlosen Tarif für kleine Teams?',
    a: 'Ja. Für Betriebe mit bis zu 5 Mitarbeitenden an einem Standort bieten wir eine dauerhaft kostenlose Basisversion an — inklusive digitaler Schichtplanung und Zeiterfassung. Keine Testphasen-Falle, keine versteckten Kosten. Wenn Dein Team wächst, kannst Du jederzeit flexibel upgraden. Zusätzlich gibt es 14 Tage Pro-Test mit voller Funktionalität.',
  },
]

export default function Landing() {
  const [showAuth, setShowAuth] = useState<'login' | 'register' | null>(null)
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
    <div className="min-h-screen bg-lilac-50 overflow-x-clip font-sans">
      {/* Navbar */}
      <header className="fixed top-0 z-50 w-full bg-lilac-50/90 backdrop-blur-md border-b border-lilac-200/60">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="bg-lilac-800 text-white w-9 h-9 rounded-2xl flex items-center justify-center font-extrabold text-base">S</div>
            <span className="font-extrabold text-lg text-blackish tracking-tight">Shifteroo</span>
          </a>
          <nav className="hidden lg:flex items-center gap-8">
            <a href="#features" className="text-sm font-medium text-blackish/60 hover:text-lilac-800 transition-colors">Funktionen</a>
            <a href="#kunden" className="text-sm font-medium text-blackish/60 hover:text-lilac-800 transition-colors">Kunden</a>
            <a href="#preise" className="text-sm font-medium text-blackish/60 hover:text-lilac-800 transition-colors">Preise</a>
            <a href="#faq" className="text-sm font-medium text-blackish/60 hover:text-lilac-800 transition-colors">Ressourcen</a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowAuth('login')}
              className="text-sm font-semibold text-blackish/70 hover:text-lilac-800 px-3 py-2 transition-colors"
            >
              Anmelden
            </button>
            <button
              type="button"
              onClick={() => setShowAuth('register')}
              className="px-4 sm:px-5 py-2.5 bg-lilac-800 text-white rounded-full text-sm font-semibold hover:bg-lilac-900 transition-all hover:scale-[1.02]"
            >
              Kostenlos testen
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative pt-28 sm:pt-36 pb-16 sm:pb-24 px-5 sm:px-6">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold uppercase tracking-wider bg-lilac-100 text-lilac-800 mb-6 border border-lilac-200">
            Die #1 App für Schichtbetriebe in Deutschland
          </span>
          <p className="text-sm font-bold text-lilac-500 tracking-widest uppercase mb-3">Planen. Erfassen. Abrechnen.</p>
          <h1 className="text-4xl sm:text-5xl md:text-[3.25rem] font-extrabold text-blackish leading-[1.12] mb-5 tracking-tight">
            Alles in einer App.
          </h1>
          <p className="text-base sm:text-lg text-blackish/60 max-w-2xl mx-auto mb-8 leading-relaxed">
            Dienstplanung, rechtssichere Zeiterfassung (BAG-konform) und DATEV-Lohnvorbereitung an einem Ort.
            Schluss mit Excel, Zettelwirtschaft und rechtlicher Unsicherheit.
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
              className="flex-1 border border-lilac-200 rounded-full px-5 py-3.5 text-sm bg-white focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none shadow-card"
              required
            />
            <button
              type="submit"
              className="px-7 py-3.5 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full text-sm font-bold transition-all hover:scale-[1.02] shrink-0"
            >
              Kostenlos starten
            </button>
          </form>
          <p className="text-xs text-blackish/45 mb-10">
            Keine Kreditkarte nötig · In 2 Min. startklar · 100 % DSGVO-konform
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 text-sm text-blackish/55">
            <div className="flex items-center gap-1.5">
              <span className="text-amber-500 font-bold">4.9</span>
              <span className="text-amber-400 tracking-tighter">★★★★★</span>
              <span className="text-blackish/40">App Store</span>
            </div>
            <div className="hidden sm:block w-px h-4 bg-lilac-300" />
            <p>
              Über <strong className="text-blackish font-semibold">25.000 Betriebe</strong> in DACH vertrauen uns
            </p>
          </div>
        </div>
      </section>

      {/* Feature pillars */}
      <section id="features" className="relative py-16 sm:py-20 bg-gradient-to-b from-lilac-100 to-lilac-200">
        <div className="absolute bottom-0 left-0 h-24 w-full bg-gradient-to-b from-transparent to-lilac-50 pointer-events-none" />
        <div className="max-w-6xl mx-auto px-5 sm:px-6 relative z-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-blackish mb-3 tracking-tight">
            Vier Module. Ein System.
          </h2>
          <p className="text-center text-blackish/50 mb-12 max-w-xl mx-auto text-sm sm:text-base">
            Vom Schichtplan bis zur DATEV-Datei — alles, was Dein Betrieb braucht, ohne Tool-Chaos.
          </p>
          <div className="grid sm:grid-cols-2 gap-5 lg:gap-6">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="bg-white rounded-3xl p-6 sm:p-7 shadow-card hover:shadow-card-hover transition-shadow border border-white/80 flex flex-col"
              >
                <div className="w-12 h-12 rounded-2xl bg-lilac-50 text-lilac-800 flex items-center justify-center mb-4">
                  {f.icon}
                </div>
                <h3 className="font-extrabold text-blackish text-lg mb-2">{f.title}</h3>
                <p className="text-sm text-blackish/55 leading-relaxed flex-1 mb-4">{f.desc}</p>
                <button
                  type="button"
                  onClick={() => setShowAuth('register')}
                  className="text-sm font-semibold text-lilac-800 hover:text-lilac-900 text-left"
                >
                  {f.cta} →
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Metrics + testimonials */}
      <section id="kunden" className="py-16 sm:py-20 px-5 sm:px-6 bg-lilac-50">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-14">
            {STATS.map((s) => (
              <div key={s.value} className="bg-white rounded-3xl p-6 text-center shadow-card border border-lilac-100">
                <p className="text-3xl sm:text-4xl font-extrabold text-lilac-800 mb-2 tracking-tight">{s.value}</p>
                <p className="text-sm text-blackish/50 leading-snug">{s.label}</p>
              </div>
            ))}
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-blackish mb-10 tracking-tight">
            Was Betriebe wie Deiner sagen
          </h2>
          <div className="grid md:grid-cols-2 gap-5 lg:gap-6">
            {TESTIMONIALS.map((t) => (
              <blockquote
                key={t.name}
                className="bg-white rounded-3xl p-6 sm:p-8 shadow-card border border-lilac-100 flex flex-col"
              >
                <p className="text-blackish/70 leading-relaxed text-sm sm:text-[0.95rem] flex-1 mb-6">
                  „{t.quote}“
                </p>
                <footer className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-lilac-100 text-lilac-800 font-bold text-sm flex items-center justify-center shrink-0">
                    {t.initials}
                  </div>
                  <div>
                    <p className="font-bold text-blackish text-sm">{t.name}</p>
                    <p className="text-xs text-blackish/45">{t.role}</p>
                  </div>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section id="preise" className="py-16 sm:py-20 px-5 sm:px-6 bg-gradient-to-b from-lilac-100/80 to-lilac-50">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-blackish mb-4 tracking-tight">
            Fair und transparent
          </h2>
          <p className="text-blackish/55 mb-8 leading-relaxed">
            Bis 5 Mitarbeitende dauerhaft kostenlos. 14 Tage Pro ohne Kreditkarte. Wenn Dein Team wächst, wächst Shifteroo mit — ohne Tool-Wechsel.
          </p>
          <button
            type="button"
            onClick={() => setShowAuth('register')}
            className="px-8 py-3.5 bg-lilac-800 text-white rounded-full text-base font-bold hover:bg-lilac-900 transition-all hover:scale-[1.02]"
          >
            Kostenlos starten
          </button>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16 sm:py-20 px-5 sm:px-6 bg-lilac-50">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-blackish mb-10 tracking-tight">
            Häufig gestellte Fragen
          </h2>
          <div className="space-y-3">
            {FAQS.map((item, i) => {
              const open = openFaq === i
              return (
                <div
                  key={item.q}
                  className="bg-white rounded-2xl border border-lilac-100 shadow-card overflow-hidden"
                >
                  <button
                    type="button"
                    className="w-full flex items-start justify-between gap-4 px-5 py-4 text-left"
                    onClick={() => setOpenFaq(open ? null : i)}
                    aria-expanded={open}
                  >
                    <span className="font-bold text-blackish text-sm sm:text-base pr-2">{item.q}</span>
                    <span
                      className={`text-lilac-500 shrink-0 transition-transform text-lg leading-none ${open ? 'rotate-45' : ''}`}
                    >
                      +
                    </span>
                  </button>
                  {open && (
                    <div className="px-5 pb-5 text-sm text-blackish/60 leading-relaxed border-t border-lilac-50 pt-3">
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
        <div className="max-w-3xl mx-auto bg-lilac-800 rounded-4xl p-8 sm:p-12 text-center shadow-banner">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white mb-3 tracking-tight">
            14 Tage kostenlos. Volle Funktionalität. Kein Risiko.
          </h2>
          <p className="text-lilac-200 mb-8 text-sm sm:text-base">
            Keine Kreditkarte · In 2 Minuten startklar · 100 % DSGVO · Gehostet in Deutschland
          </p>
          <button
            type="button"
            onClick={() => setShowAuth('register')}
            className="px-8 py-3.5 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full text-base font-bold transition-all hover:scale-[1.02] inline-block"
          >
            Jetzt Shifteroo starten
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-lilac-200/90 border-t border-lilac-300/40 pt-14 pb-10 px-5 sm:px-6">
        <div className="max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="bg-lilac-800 text-white w-8 h-8 rounded-xl flex items-center justify-center font-extrabold text-sm">S</div>
              <span className="font-extrabold text-blackish">Shifteroo</span>
            </div>
            <p className="text-sm text-blackish/50 leading-relaxed">
              Planen. Erfassen. Abrechnen. — für Cafés, Einzelhandel, Salons und Handwerk in DACH.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-lilac-800 mb-3">Produkt</p>
            <ul className="space-y-2 text-sm text-blackish/55">
              <li><a href="#features" className="hover:text-lilac-800">Funktionen</a></li>
              <li><a href="#preise" className="hover:text-lilac-800">Preise</a></li>
              <li><a href="#kunden" className="hover:text-lilac-800">Kunden</a></li>
              <li><a href="#faq" className="hover:text-lilac-800">Ressourcen</a></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-lilac-800 mb-3">Rechtliches</p>
            <ul className="space-y-2 text-sm text-blackish/55">
              <li><a href="#" className="hover:text-lilac-800">Impressum</a></li>
              <li><a href="#" className="hover:text-lilac-800">Datenschutz</a></li>
              <li><a href="#" className="hover:text-lilac-800">AGB</a></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-lilac-800 mb-3">Sicherheit</p>
            <p className="text-sm text-blackish/55 leading-relaxed">
              🇩🇪 Gehostet in Frankfurt am Main<br />
              100 % DSGVO-konform · EU-Server
            </p>
          </div>
        </div>
        <div className="max-w-6xl mx-auto flex flex-wrap justify-between gap-3 pt-6 border-t border-lilac-300/50 text-xs text-lilac-500">
          <p>© {new Date().getFullYear()} Shifteroo. Made in Berlin.</p>
          <p>Keine Datenweitergabe an Dritte</p>
        </div>
      </footer>

      {/* Auth Modal */}
      {showAuth && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-lilac-300/70 backdrop-blur-sm p-4"
          onClick={() => setShowAuth(null)}
        >
          <div
            className="bg-white rounded-4xl shadow-banner w-full max-w-md p-7 sm:p-8 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex mb-6 gap-1 bg-lilac-50 rounded-full p-1">
              <button
                type="button"
                className={`flex-1 py-2 text-sm font-semibold rounded-full transition-all ${showAuth === 'login' ? 'bg-white text-lilac-800 shadow-sm' : 'text-lilac-400 hover:text-lilac-500'}`}
                onClick={() => setShowAuth('login')}
              >
                Anmelden
              </button>
              <button
                type="button"
                className={`flex-1 py-2 text-sm font-semibold rounded-full transition-all ${showAuth === 'register' ? 'bg-white text-lilac-800 shadow-sm' : 'text-lilac-400 hover:text-lilac-500'}`}
                onClick={() => setShowAuth('register')}
              >
                Registrieren
              </button>
            </div>

            {showAuth === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blackish/70 mb-1">Benutzername</label>
                  <input
                    type="text"
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    required
                    className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blackish/70 mb-1">Passwort</label>
                  <input
                    type="password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    required
                    className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none"
                  />
                </div>
                {loginError && <p className="text-red-500 text-sm">{loginError}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full font-bold transition-all disabled:opacity-50"
                >
                  {loading ? 'Wird angemeldet...' : 'Anmelden'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-blackish/70 mb-1">Vorname</label>
                    <input
                      type="text"
                      value={regData.first_name}
                      onChange={(e) => setRegData({ ...regData, first_name: e.target.value })}
                      required
                      className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blackish/70 mb-1">Nachname</label>
                    <input
                      type="text"
                      value={regData.last_name}
                      onChange={(e) => setRegData({ ...regData, last_name: e.target.value })}
                      required
                      className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-blackish/70 mb-1">E-Mail</label>
                  <input
                    type="email"
                    value={regData.email}
                    onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                    required
                    className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blackish/70 mb-1">Benutzername</label>
                  <input
                    type="text"
                    value={regData.username}
                    onChange={(e) => setRegData({ ...regData, username: e.target.value })}
                    required
                    className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-blackish/70 mb-1">Passwort</label>
                    <input
                      type="password"
                      value={regData.password}
                      onChange={(e) => setRegData({ ...regData, password: e.target.value })}
                      required
                      className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blackish/70 mb-1">Bestätigen</label>
                    <input
                      type="password"
                      value={regData.password_confirm}
                      onChange={(e) => setRegData({ ...regData, password_confirm: e.target.value })}
                      required
                      className="w-full border border-lilac-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-lilac-400 focus:border-lilac-400 focus:outline-none"
                    />
                  </div>
                </div>
                {regError && <p className="text-red-500 text-sm">{regError}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-lime-300 text-blackish border-4 border-lime-300 hover:border-lime-400 hover:bg-lime-400 rounded-full font-bold transition-all disabled:opacity-50"
                >
                  {loading ? 'Konto wird erstellt...' : 'Kostenlos registrieren'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => setShowAuth(null)}
              className="mt-4 w-full text-sm text-lilac-400 hover:text-lilac-500"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
