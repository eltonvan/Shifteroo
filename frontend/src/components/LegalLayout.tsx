import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { pending } from '../legal'
import { useTermsVersion } from '../services/terms'
import { openCookieSettings } from './CookieNotice'

/** A value from legal.ts; unfilled placeholders are highlighted. */
export function Fill({ value }: { value: string }) {
  return pending(value)
    ? <mark className="rounded bg-yellow-200 px-1 text-ink">{value}</mark>
    : <>{value}</>
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      <div className="mt-2 space-y-3 text-sm leading-relaxed text-ink/75">{children}</div>
    </section>
  )
}

/** Links to the contract texts; nothing while they are unpublished drafts. */
export function ContractLinks() {
  if (!useTermsVersion()) return null
  return (
    <>
      <Link to="/agb" className="hover:text-accent">AGB</Link>
      <Link to="/av-vertrag" className="hover:text-accent">Auftragsverarbeitung</Link>
      <Link to="/anbieterwechsel" className="hover:text-accent">Datenexport und Wechsel</Link>
      <Link to="/leistungen" className="hover:text-accent">Leistungen und Preise</Link>
    </>
  )
}

export default function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-hairline bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Link to="/"><img src="/logo-horizontal.png" alt="Shifteroo" className="h-8 w-auto" /></Link>
          <Link to="/" className="text-sm font-medium text-ink/60 hover:text-accent">Zur Startseite</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-3xl font-extrabold text-ink">{title}</h1>
        {children}
      </main>
      <footer className="mx-auto max-w-3xl px-5 pb-12 text-sm text-ink/55">
        <nav className="flex flex-wrap gap-x-5 gap-y-1 border-t border-hairline pt-5">
          <Link to="/impressum" className="hover:text-accent">Impressum</Link>
          <Link to="/datenschutz" className="hover:text-accent">Datenschutz</Link>
          <ContractLinks />
          <button type="button" onClick={openCookieSettings} className="hover:text-accent">Cookie-Einstellungen</button>
        </nav>
      </footer>
    </div>
  )
}
