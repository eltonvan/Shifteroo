import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Register from '../pages/Register'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '../contexts/AuthContext'
import type { ReactNode } from 'react'

const queryClient = new QueryClient()

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>{children}</AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

describe('Register Page', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('renders registration form with all fields', () => {
    render(<Register />, { wrapper: Wrapper })
    expect(screen.getByRole('heading', { name: 'Registrieren' })).toBeInTheDocument()
    expect(screen.getByLabelText('Vorname')).toBeInTheDocument()
    expect(screen.getByLabelText('Nachname')).toBeInTheDocument()
    expect(screen.getByLabelText('Benutzername')).toBeInTheDocument()
    expect(screen.getByLabelText('E-Mail')).toBeInTheDocument()
    expect(screen.getByLabelText('Passwort')).toBeInTheDocument()
    expect(screen.getByLabelText('Passwort bestatigen')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrieren' })).toBeInTheDocument()
  })

  it('has a link to login page', () => {
    render(<Register />, { wrapper: Wrapper })
    const loginLink = screen.getByText('Anmelden')
    expect(loginLink).toBeInTheDocument()
    expect(loginLink.closest('a')).toHaveAttribute('href', '/login')
  })

  it('shows error when passwords do not match', async () => {
    render(<Register />, { wrapper: Wrapper })
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Vorname'), 'Test')
    await user.type(screen.getByLabelText('Nachname'), 'User')
    await user.type(screen.getByLabelText('Benutzername'), 'testuser')
    await user.type(screen.getByLabelText('E-Mail'), 'test@example.com')
    await user.type(screen.getByLabelText('Passwort'), 'Password123!')
    await user.type(screen.getByLabelText('Passwort bestatigen'), 'DifferentPass1!')

    await user.click(screen.getByRole('button', { name: 'Registrieren' }))

    await waitFor(() => {
      expect(screen.getByText(/Passworter stimmen nicht uberein/i)).toBeInTheDocument()
    })
  })

  it('shows error on failed registration', async () => {
    const api = await import('../services/api')
    vi.spyOn(api.default, 'post').mockRejectedValueOnce(
      { response: { data: { username: ['A user with that username already exists.'] } } }
    )

    render(<Register />, { wrapper: Wrapper })
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Vorname'), 'Test')
    await user.type(screen.getByLabelText('Nachname'), 'User')
    await user.type(screen.getByLabelText('Benutzername'), 'existing')
    await user.type(screen.getByLabelText('E-Mail'), 'test@example.com')
    await user.type(screen.getByLabelText('Passwort'), 'SecurePass123!')
    await user.type(screen.getByLabelText('Passwort bestatigen'), 'SecurePass123!')

    await user.click(screen.getByRole('button', { name: 'Registrieren' }))

    await waitFor(() => {
      expect(screen.getByText(/Registrierung fehlgeschlagen|already exists/i)).toBeInTheDocument()
    })

    vi.restoreAllMocks()
  })

  it('requires all fields', () => {
    render(<Register />, { wrapper: Wrapper })
    expect(screen.getByLabelText('Vorname')).toBeRequired()
    expect(screen.getByLabelText('Nachname')).toBeRequired()
    expect(screen.getByLabelText('Benutzername')).toBeRequired()
    expect(screen.getByLabelText('E-Mail')).toBeRequired()
    expect(screen.getByLabelText('Passwort')).toBeRequired()
    expect(screen.getByLabelText('Passwort bestatigen')).toBeRequired()
  })
})
