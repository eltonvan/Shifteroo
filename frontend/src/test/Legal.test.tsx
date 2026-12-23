import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Impressum from '../pages/Impressum'
import Datenschutz from '../pages/Datenschutz'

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
