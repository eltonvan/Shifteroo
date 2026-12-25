import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Billing from '../pages/Billing'
import ReadOnlyNotice from '../components/ReadOnlyNotice'
import api from '../services/api'

const auth = vi.hoisted(() => ({ user: null as unknown, refreshUser: vi.fn(() => Promise.resolve()) }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))

const status = {
  enabled: true, test_mode: false, status: '', subscribed: false, read_only: false,
  trial_ends_at: '2020-01-01T00:00:00Z', active_employees: 3, billed_employees: 5, min_employees: 5,
  intro: true, intro_ends_at: null, intro_monthly_cents: 975, regular_monthly_cents: 1950, vat_percent: 19,
  current_period_end: null, cancel_at: null, has_customer: false, terms_required: false,
}

function open(changes = {}, url = '/billing') {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { ...status, ...changes, terms_version: '2027-01' } } as never)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}><Billing /></MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => { vi.restoreAllMocks(); auth.refreshUser = vi.fn(() => Promise.resolve()) })

describe('Billing', () => {
  it('shows the price now, with VAT, and the price afterwards before ordering', async () => {
    open()
    expect(await screen.findByText('9,75 €')).toBeInTheDocument()
    expect(screen.getByText('11,60 €')).toBeInTheDocument()
    expect(screen.getByText('19,50 €')).toBeInTheDocument()
    expect(screen.getByText(/ab dem 13\. bezahlten Monat/)).toBeInTheDocument()
  })

  it('goes to the order page', async () => {
    open()
    const post = vi.spyOn(api, 'post').mockRejectedValue({ response: { data: { detail: 'Es besteht bereits ein Abo.' } } })
    await userEvent.click(await screen.findByRole('button', { name: 'Weiter zur Bestellung' }))
    expect(post).toHaveBeenCalledWith('/billing/checkout/', { accept_terms: false })
    expect(await screen.findByRole('alert')).toHaveTextContent('Es besteht bereits ein Abo.')
  })

  it('asks for the terms if they were not accepted yet', async () => {
    open({ terms_required: true })
    expect(await screen.findByRole('checkbox')).toBeRequired()
  })

  it('offers no order with a running subscription and lifts the read-only notice', async () => {
    open({ subscribed: true, status: 'active', has_customer: true, current_period_end: '2027-02-01T12:00:00Z' }, '/billing?order=done')
    expect(await screen.findByText(/Nächste Abrechnung am 01\.02\.2027/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Weiter zur Bestellung' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Kündigung/ })).toBeInTheDocument()
    expect(auth.refreshUser).toHaveBeenCalledTimes(1)
  })

  it('says so while ordering is not possible yet', async () => {
    open({ enabled: false })
    expect(await screen.findByText(/noch nicht freigeschaltet/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('ReadOnlyNotice', () => {
  const show = (role: string, read_only = true) => {
    auth.user = { membership: { role, read_only } }
    render(<MemoryRouter><ReadOnlyNotice /></MemoryRouter>)
  }
  it('sends owners to the order page', () => {
    show('OWNER')
    expect(screen.getByRole('link', { name: 'Jetzt bestellen' })).toHaveAttribute('href', '/billing')
  })
  it('stays away from staff and paying companies', () => {
    show('EMPLOYEE')
    show('OWNER', false)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
