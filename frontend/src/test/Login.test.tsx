import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Login from '../pages/Login'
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

describe('Login Page', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('renders login form with all required fields', () => {
    render(<Login />, { wrapper: Wrapper })
    expect(screen.getByRole('heading', { name: 'Anmelden' })).toBeInTheDocument()
    expect(screen.getByLabelText('Benutzername oder E-Mail')).toBeInTheDocument()
    expect(screen.getByLabelText('Passwort')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeInTheDocument()
  })

  it('has a link to register page', () => {
    render(<Login />, { wrapper: Wrapper })
    const registerLink = screen.getByText('Registrieren')
    expect(registerLink).toBeInTheDocument()
    expect(registerLink.closest('a')).toHaveAttribute('href', '/register')
  })

  it('displays error message on failed login', async () => {
    const api = await import('../services/api')
    vi.spyOn(api.default, 'post').mockRejectedValueOnce(
      { response: { data: { non_field_errors: ['Invalid credentials'] } } }
    )

    render(<Login />, { wrapper: Wrapper })

    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Benutzername oder E-Mail'), 'baduser')
    await user.type(screen.getByLabelText('Passwort'), 'badpass')
    await user.click(screen.getByRole('button', { name: 'Anmelden' }))

    await waitFor(() => {
      expect(screen.getByText(/Invalid credentials/i)).toBeInTheDocument()
    })

    vi.restoreAllMocks()
  })

  it('requires username and password fields', () => {
    render(<Login />, { wrapper: Wrapper })
    expect(screen.getByLabelText('Benutzername oder E-Mail')).toBeRequired()
    expect(screen.getByLabelText('Passwort')).toBeRequired()
  })
})
