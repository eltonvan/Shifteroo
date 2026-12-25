import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Impressum from '../pages/Impressum'
import Datenschutz from '../pages/Datenschutz'
import LegalText from '../pages/LegalText'
import TermsConsent from '../components/TermsConsent'
import api from '../services/api'

describe('legal pages', () => {
  it('shows the Impressum with the operator section', () => {
    render(<MemoryRouter><Impressum /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Impressum' })).toBeInTheDocument()
    expect(screen.getByText('Angaben gemäß § 5 DDG')).toBeInTheDocument()
  })

  it('names the processors in the privacy statement', () => {
    render(<MemoryRouter><Datenschutz /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Datenschutzerklärung' })).toBeInTheDocument()
    expect(screen.getAllByText(/Cloudflare Turnstile/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Brevo \(Sendinblue/).length).toBeGreaterThan(0)
  })
})

describe('contract texts', () => {
  const config = (terms_version: string) => vi.spyOn(api, 'get').mockResolvedValue({ data: { terms_version } } as never)

  it('hides drafts and does not ask for consent', async () => {
    config('')
    render(<MemoryRouter><LegalText name="agb" /><TermsConsent accepted={false} onChange={() => {}} /></MemoryRouter>)
    expect(await screen.findByText(/noch nicht veröffentlicht/)).toBeInTheDocument()
    expect(screen.queryByText(/Geltung|§ 1/)).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('shows them and requires consent once published', async () => {
    config('2027-01')
    render(<MemoryRouter><LegalText name="agb" /><TermsConsent accepted={false} onChange={() => {}} /></MemoryRouter>)
    expect(await screen.findByRole('checkbox')).toBeRequired()
    expect(await screen.findByRole('heading', { name: /§ 1 / })).toBeInTheDocument()
  })
})
