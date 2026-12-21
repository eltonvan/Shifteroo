import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import CookieNotice, { CONSENT_KEY, openCookieSettings } from '../components/CookieNotice'

const at = (url = '/') => render(<MemoryRouter initialEntries={[url]}><CookieNotice /></MemoryRouter>)

describe('cookie notice', () => {
  beforeEach(() => localStorage.clear())

  it('shows on the first visit and stays away once confirmed', async () => {
    at()
    expect(screen.getByRole('dialog')).toHaveTextContent('technisch notwendige')
    await userEvent.click(screen.getByRole('button', { name: 'Verstanden' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem(CONSENT_KEY)).not.toBeNull()
  })

  it('does not show again after confirming', () => {
    localStorage.setItem(CONSENT_KEY, '2026-12-18')
    at()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('can be reopened from the footer link, with details', async () => {
    localStorage.setItem(CONSENT_KEY, '2026-12-18')
    at()
    openCookieSettings()
    expect(await screen.findByRole('dialog')).toHaveTextContent('Sicherheitsprüfung')
  })

  it('never covers the kiosk tablet', () => {
    at('/kiosk')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
