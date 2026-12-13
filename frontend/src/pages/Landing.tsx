import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import SocialLogin from '../components/SocialLogin'
import Captcha from '../components/Captcha'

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
    a: 'Mit einem Klick. Alle genehmigten Stunden, Abwesenheiten (Urlaub, Krankheit) und relevanten Zuschläge (Nacht, Sonn- und Feiertag) werden automatisch aufbereitet. Du exportierst eine standardisierte Datei im DATEV LODAS- oder Lohn-und-Gehalt-Format, die Deine Kanzlei direkt ohne manuelle Nacharbeit einlesen kann. Zusätzlich führen wir eine Minijob-Warnliste für die 633-€-Grenze.',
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
  const [captcha, setCaptcha] = useState('')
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
      await register({ ...regData, turnstile_token: captcha })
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
            <div className="bg-accent text-white w-9 h-9 rounded-2xl flex items-center justify-center font-extrabold text-base">S</div>
            <span className="font-extrabold text-lg text-ink tracking-tight">Shifteroo</span>
          </a>
          <nav className="hidden lg:flex items-center gap-8">
            <a href="#features" className="text-sm font-medium text-ink/60 hover:text-accent transition-colors">Funktionen</a>
            <a href="#kunden" className="text-sm font-medium text-ink/60 hover:text-accent transition-colors">Kunden</a>
            <a href="#preise" className="text-sm font-medium text-ink/60 hover:text-accent transition-colors">Preise</a>
            <a href="#faq" className="text-sm font-medium text-ink/60 hover:text-accent transition-colors">Ressourcen</a>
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
            Die #1 App für Schichtbetriebe in Deutschland
          </span>
          <p className="text-sm font-bold text-terracotta tracking-widest uppercase mb-3">Planen. Erfassen. Abrechnen.</p>
          <h1 className="font-serif text-4xl sm:text-5xl md:text-[3.5rem] font-medium text-ink leading-[1.08] mb-5 tracking-tightest">
            Rechtssichere <em className="italic text-accent">Zeiterfassung</em>,<br className="hidden sm:block" />
            gemacht für Dein Team.
          </h1>
          <p className="text-base sm:text-lg text-ink/60 max-w-2xl mx-auto mb-8 leading-relaxed">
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
            Keine Kreditkarte nötig · In 2 Min. startklar · 100 % DSGVO-konform
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 text-sm text-ink/55">
            <div className="flex items-center gap-1.5">
              <span className="text-amber-500 font-bold">4.9</span>
              <span className="text-amber-400 tracking-tighter">★★★★★</span>
              <span className="text-ink/40">App Store</span>
            </div>
            <div className="hidden sm:block w-px h-4 bg-pill" />
            <p>
              Über <strong className="text-ink font-semibold">25.000 Betriebe</strong> in DACH vertrauen uns
            </p>
          </div>
        </div>
      </section>

      {/* Feature pillars */}
      <section id="features" className="relative py-16 sm:py-20 bg-gradient-to-b from-wash to-hairline">
        <div className="absolute bottom-0 left-0 h-24 w-full bg-gradient-to-b from-transparent to-paper pointer-events-none" />
        <div className="max-w-6xl mx-auto px-5 sm:px-6 relative z-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-ink mb-3 tracking-tight">
            Vier Module. Ein System.
          </h2>
          <p className="text-center text-ink/50 mb-12 max-w-xl mx-auto text-sm sm:text-base">
            Vom Schichtplan bis zur DATEV-Datei — alles, was Dein Betrieb braucht, ohne Tool-Chaos.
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

      {/* Metrics + testimonials */}
      <section id="kunden" className="py-16 sm:py-20 px-5 sm:px-6 bg-paper">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-14">
            {STATS.map((s) => (
              <div key={s.value} className="bg-white rounded-3xl p-6 text-center shadow-card border border-hairline">
                <p className="text-3xl sm:text-4xl font-extrabold text-accent mb-2 tracking-tight">{s.value}</p>
                <p className="text-sm text-ink/50 leading-snug">{s.label}</p>
              </div>
            ))}
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-center text-ink mb-10 tracking-tight">
            Was Betriebe wie Deiner sagen
          </h2>
          <div className="grid md:grid-cols-2 gap-5 lg:gap-6">
            {TESTIMONIALS.map((t) => (
              <blockquote
                key={t.name}
                className="bg-white rounded-3xl p-6 sm:p-8 shadow-card border border-hairline flex flex-col"
              >
                <p className="text-ink/70 leading-relaxed text-sm sm:text-[0.95rem] flex-1 mb-6">
                  „{t.quote}“
                </p>
                <footer className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-wash text-accent font-bold text-sm flex items-center justify-center shrink-0">
                    {t.initials}
                  </div>
                  <div>
                    <p className="font-bold text-ink text-sm">{t.name}</p>
                    <p className="text-xs text-ink/45">{t.role}</p>
                  </div>
                </footer>
              </blockquote>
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
            Bis 5 Mitarbeitende dauerhaft kostenlos. 14 Tage Pro ohne Kreditkarte. Wenn Dein Team wächst, wächst Shifteroo mit — ohne Tool-Wechsel.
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
            14 Tage kostenlos. Volle Funktionalität. Kein Risiko.
          </h2>
          <p className="text-muted mb-8 text-sm sm:text-base">
            Keine Kreditkarte · In 2 Minuten startklar · 100 % DSGVO · Gehostet in Deutschland
          </p>
          <button
            type="button"
            onClick={() => setShowAuth('register')}
            className="px-8 py-3.5 bg-accent text-white border border-accent hover:bg-ink rounded-full text-base font-bold transition-all hover:scale-[1.02] inline-block"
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
              <div className="bg-accent text-white w-8 h-8 rounded-xl flex items-center justify-center font-extrabold text-sm">S</div>
              <span className="font-extrabold text-ink">Shifteroo</span>
            </div>
            <p className="text-sm text-ink/50 leading-relaxed">
              Planen. Erfassen. Abrechnen. — für Cafés, Einzelhandel, Salons und Handwerk in DACH.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-accent mb-3">Produkt</p>
            <ul className="space-y-2 text-sm text-ink/55">
              <li><a href="#features" className="hover:text-accent">Funktionen</a></li>
              <li><a href="#preise" className="hover:text-accent">Preise</a></li>
              <li><a href="#kunden" className="hover:text-accent">Kunden</a></li>
              <li><a href="#faq" className="hover:text-accent">Ressourcen</a></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-accent mb-3">Rechtliches</p>
            <ul className="space-y-2 text-sm text-ink/55">
              <li><a href="#" className="hover:text-accent">Impressum</a></li>
              <li><a href="#" className="hover:text-accent">Datenschutz</a></li>
              <li><a href="#" className="hover:text-accent">AGB</a></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-accent mb-3">Sicherheit</p>
            <p className="text-sm text-ink/55 leading-relaxed">
              🇩🇪 Gehostet in Frankfurt am Main<br />
              100 % DSGVO-konform · EU-Server
            </p>
          </div>
        </div>
        <div className="max-w-6xl mx-auto flex flex-wrap justify-between gap-3 pt-6 border-t border-hairline/50 text-xs text-terracotta">
          <p>© {new Date().getFullYear()} Shifteroo. Made in Berlin.</p>
          <p>Keine Datenweitergabe an Dritte</p>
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

            <SocialLogin onSuccess={() => navigate('/dashboard')} />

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
