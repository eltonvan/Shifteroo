// Cookie / storage notice for the website. Shifteroo only stores what is technically
// necessary (login, kiosk data, the Cloudflare captcha), which needs no consent under
// § 25 TDDDG, so this is an information panel with a choice kept for later: if optional
// services (analytics, ...) are ever added, they must stay off until accepted here.
import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Link, useLocation } from 'react-router-dom'

export const CONSENT_KEY = 'cookie-notice'
export const OPEN_EVENT = 'open-cookie-notice'

/** Footer links call this to show the panel again. */
export const openCookieSettings = () => window.dispatchEvent(new Event(OPEN_EVENT))

const HIDDEN_ON = ['/kiosk', '/app', '/tap']

export default function CookieNotice() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(() => localStorage.getItem(CONSENT_KEY) === null)
  const [details, setDetails] = useState(false)

  useEffect(() => {
    const show = () => { setDetails(true); setOpen(true) }
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])

  // The installed app and the staff screens (tablet, phone) never show it.
  if (!open || Capacitor.isNativePlatform() || HIDDEN_ON.includes(pathname)) return null

  const accept = () => {
    localStorage.setItem(CONSENT_KEY, new Date().toISOString())
    setOpen(false)
    setDetails(false)
  }

  return (
    <div role="dialog" aria-label="Cookie-Hinweis" className="fixed inset-x-0 bottom-0 z-50 p-3 sm:p-4">
      <div className="mx-auto max-w-3xl rounded-2xl border border-hairline bg-white p-5 shadow-xl">
        <h2 className="text-base font-semibold text-ink">Cookies und lokaler Speicher</h2>
        <p className="mt-1 text-sm text-ink/70">
          Wir verwenden ausschließlich technisch notwendige Speicher, damit Anmeldung und Stempeluhr funktionieren.
          Es gibt keine Werbe- oder Tracking-Cookies und keine Weitergabe an Werbenetzwerke.
        </p>
        {details && (
          <ul className="mt-3 space-y-2 text-sm text-ink/70">
            <li><strong className="text-ink">Anmeldung:</strong> Ihr Sitzungs-Token wird im lokalen Speicher Ihres Browsers abgelegt, bis Sie sich abmelden.</li>
            <li><strong className="text-ink">Stempeluhr:</strong> Geräte-Kopplung, Mitarbeiterliste und noch nicht übertragene Stempelungen werden lokal gespeichert, damit sie auch offline funktionieren.</li>
            <li><strong className="text-ink">Sicherheitsprüfung:</strong> Bei Registrierung und Passwort-Zurücksetzen lädt Cloudflare Turnstile, um Missbrauch durch Bots zu verhindern.</li>
            <li><strong className="text-ink">Diese Auswahl:</strong> Ihre Bestätigung dieses Hinweises wird ebenfalls lokal gespeichert.</li>
          </ul>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={accept} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
            Verstanden
          </button>
          <button onClick={() => setDetails((d) => !d)} className="text-sm font-medium text-ink/60 hover:text-accent">
            {details ? 'Details ausblenden' : 'Details anzeigen'}
          </button>
          <Link to="/datenschutz" className="text-sm font-medium text-ink/60 hover:text-accent">Datenschutz</Link>
        </div>
      </div>
    </div>
  )
}
