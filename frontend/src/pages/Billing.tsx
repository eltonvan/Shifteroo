import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import api, { formatApiErrors } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import TermsConsent from '../components/TermsConsent'

interface BillingStatus {
  enabled: boolean
  test_mode: boolean
  status: string
  subscribed: boolean
  read_only: boolean
  trial_ends_at: string
  active_employees: number
  billed_employees: number
  min_employees: number
  intro: boolean
  intro_ends_at: string | null
  intro_monthly_cents: number
  regular_monthly_cents: number
  vat_percent: number
  current_period_end: string | null
  cancel_at: string | null
  has_customer: boolean
  terms_required: boolean
}

const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
const day = (iso: string) => new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })

export default function Billing() {
  const [search] = useSearchParams()
  const justOrdered = search.get('order') === 'done'
  const { refreshUser } = useAuth()
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const { data, isLoading, isError } = useQuery({
    queryKey: ['billing'],
    // Ask Stripe directly: its notification can arrive after the customer is back here.
    queryFn: async () => (await api.get('/billing/', { params: { refresh: 1 } })).data as BillingStatus,
    refetchInterval: (query) => (justOrdered && !query.state.data?.subscribed && query.state.dataUpdateCount < 10 ? 3000 : false),
  })

  // Takes the read-only notice away as soon as the order went through.
  const told = useRef(false)
  useEffect(() => {
    if (justOrdered && data?.subscribed && !told.current) {
      told.current = true
      refreshUser().catch(() => {})
    }
  }, [justOrdered, data?.subscribed, refreshUser])

  async function open(page: 'checkout' | 'portal') {
    setBusy(true)
    setError('')
    try {
      const res = await api.post(`/billing/${page}/`, page === 'checkout' ? { accept_terms: accepted } : {})
      window.location.assign(res.data.url)
    } catch (err) {
      setError(formatApiErrors(err, 'Das hat nicht geklappt. Bitte erneut versuchen.').join(' '))
      setBusy(false)
    }
  }

  if (isLoading) return <p className="text-stone-500">Laden...</p>
  if (isError || !data) return <p role="alert" className="text-red-600">Die Abodaten konnten nicht geladen werden.</p>

  const trialRunning = new Date(data.trial_ends_at) > new Date()
  const monthly = data.intro ? data.intro_monthly_cents : data.regular_monthly_cents
  const vat = Math.round((monthly * data.vat_percent) / 100)
  const button = 'rounded-lg px-5 py-2.5 text-sm font-semibold disabled:opacity-50'

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Abo &amp; Rechnung</h1>

      {data.enabled && data.test_mode && (
        <p className="rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
          Testmodus: Bestellungen kosten nichts, es wird kein Geld eingezogen.
        </p>
      )}
      {justOrdered && !data.subscribed && (
        <p role="status" className="rounded-xl border bg-white p-4 text-sm text-stone-600">
          Ihre Bestellung wird verarbeitet. Das dauert meist nur wenige Sekunden.
        </p>
      )}

      <section className="rounded-xl border bg-white p-6">
        <h2 className="mb-1 font-bold text-stone-800">Status</h2>
        <p className="text-sm text-stone-600"><StatusText data={data} trialRunning={trialRunning} /></p>
        {data.has_customer && data.enabled && (
          <button onClick={() => open('portal')} disabled={busy} className={`${button} mt-4 border border-accent text-accent hover:bg-wash`}>
            Rechnungen, Zahlungsart und Kündigung
          </button>
        )}
      </section>

      <section className="rounded-xl border bg-white p-6">
        <h2 className="mb-3 font-bold text-stone-800">{data.subscribed ? 'Nächste Abrechnung' : 'Ihr Preis'}</h2>
        <dl className="space-y-2 text-sm">
          <Row label="Aktive Mitarbeiter" value={String(data.active_employees)} />
          {data.billed_employees !== data.active_employees && (
            <Row label="Berechnet (Mindestabnahme)" value={String(data.billed_employees)} />
          )}
          <Row label={data.intro ? 'Einführungspreis je Monat, netto' : 'Preis je Monat, netto'} value={euro(monthly)} strong />
          <Row label={`${data.vat_percent} % Umsatzsteuer`} value={euro(vat)} />
          <Row label="Gesamt je Monat" value={euro(monthly + vat)} strong />
          {data.intro && (
            <Row
              label={data.intro_ends_at ? `Regulärer Preis für Abrechnungen nach dem ${day(data.intro_ends_at)}, netto` : 'Danach (ab dem 13. bezahlten Monat), netto'}
              value={euro(data.regular_monthly_cents)}
            />
          )}
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-stone-500">
          Berechnet werden die am Abrechnungstag aktiven Mitarbeiter, mindestens {data.min_employees}. Wer im Laufe des Monats
          hinzukommt, zählt ab der nächsten Abrechnung. Monatlich zum Ende des Abrechnungsmonats kündbar.
        </p>

        {!data.subscribed && data.enabled && (
          <form className="mt-5 space-y-4 border-t pt-5" onSubmit={(e) => { e.preventDefault(); open('checkout') }}>
            <p className="text-sm text-stone-600">
              {trialRunning
                ? `Die erste Zahlung wird frühestens am ${day(data.trial_ends_at)} fällig, wenn Ihre Testphase endet.`
                : 'Die erste Zahlung wird mit der Bestellung fällig.'}{' '}
              Bezahlt wird auf der sicheren Seite unseres Zahlungsdienstleisters Stripe. Nur für Unternehmen.
            </p>
            {data.terms_required && <TermsConsent accepted={accepted} onChange={setAccepted} />}
            <button type="submit" disabled={busy} className={`${button} bg-accent text-white hover:bg-ink`}>
              {busy ? 'Wird geöffnet...' : 'Weiter zur Bestellung'}
            </button>
          </form>
        )}
        {!data.enabled && (
          <p className="mt-4 text-sm text-stone-600">Die kostenpflichtige Buchung ist noch nicht freigeschaltet. Bis dahin entstehen keine Kosten.</p>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      </section>

      <p className="text-sm text-stone-500">
        Alle Daten Ihres Betriebs können Sie jederzeit unter <Link to="/reports" className="underline">Reports</Link> herunterladen.
      </p>
    </div>
  )
}

function StatusText({ data, trialRunning }: { data: BillingStatus; trialRunning: boolean }) {
  if (data.subscribed && data.cancel_at) return <>Gekündigt. Das Abo läuft noch bis zum {day(data.cancel_at)}.</>
  if (data.status === 'past_due') return <>Eine Zahlung ist offen. Bitte prüfen Sie Ihre Zahlungsart, damit Ihr Zugang erhalten bleibt.</>
  if (data.status === 'trialing') return <>Bestellt. Die erste Zahlung folgt am {day(data.current_period_end ?? data.trial_ends_at)}.</>
  if (data.subscribed) return <>Aktiv{data.current_period_end && <>. Nächste Abrechnung am {day(data.current_period_end)}</>}.</>
  if (data.read_only) return <>Lesemodus: Planung und Verwaltung sind gesperrt. Stempeln und Datenexport funktionieren weiter.</>
  if (data.enabled && trialRunning) return <>Kostenlose Testphase bis zum {day(data.trial_ends_at)}. Sie endet automatisch.</>
  return <>Kein Abo.</>
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-stone-600">{label}</dt>
      <dd className={`whitespace-nowrap ${strong ? 'font-bold text-ink' : 'text-stone-800'}`}>{value}</dd>
    </div>
  )
}
