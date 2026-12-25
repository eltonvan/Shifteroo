import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Sidebar from '../components/Sidebar'

const { auth } = vi.hoisted(() => ({ auth: { role: 'OWNER' } }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { username: 'x', first_name: '', last_name: '', membership: { role: auth.role } }, logout: vi.fn() }),
}))

const show = (role: string) => {
  auth.role = role
  render(<MemoryRouter initialEntries={['/schedules']}><Sidebar /></MemoryRouter>)
  return screen.getAllByRole('link', { hidden: true }).map((a) => a.textContent)
}

describe('Sidebar', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows each role only what it can use', () => {
    expect(show('EMPLOYEE')).toEqual(['Meine App', 'Dienstplan', 'Stundenzettel', 'Aufgaben', 'Profil'])
  })

  it('keeps billing and locations to the owner', () => {
    const supervisor = show('SUPERVISOR')
    expect(supervisor).toContain('Mitarbeiter')
    expect(supervisor).not.toContain('Standorte')
    expect(supervisor).not.toContain('Abo & Rechnung')
  })

  it('opens and closes on a phone', () => {
    show('OWNER')
    const button = screen.getByRole('button', { name: 'Menü' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(button)
    expect(screen.getByRole('button', { name: 'Schließen' })).toHaveAttribute('aria-expanded', 'true')
  })
})
