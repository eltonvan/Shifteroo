import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '../contexts/AuthContext'
import ProtectedRoute from '../components/ProtectedRoute'
import type { ReactNode } from 'react'
import api from '../services/api'

const queryClient = new QueryClient()

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  )
}

describe('ProtectedRoute', () => {
  it('redirects to /login when not authenticated', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Wrapper>
          <Routes>
            <Route path="/login" element={<div>Login Page</div>} />
            <Route path="/dashboard" element={
              <ProtectedRoute><div>Dashboard</div></ProtectedRoute>
            } />
          </Routes>
        </Wrapper>
      </MemoryRouter>
    )

    expect(screen.getByText('Login Page')).toBeInTheDocument()
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument()
  })

  describe('with a logged-in user', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    function renderAt(path: string, membership: unknown) {
      localStorage.setItem('token', 'valid-token')
      vi.spyOn(api, 'get').mockResolvedValue({
        data: { id: 1, username: 'u', email: '', first_name: '', last_name: '', membership },
      } as never)
      return render(
        <MemoryRouter initialEntries={[path]}>
          <Wrapper>
            <Routes>
              <Route path="/schedules" element={<div>Dienstplan Seite</div>} />
              <Route path="/employees" element={<ProtectedRoute><div>Mitarbeiter Seite</div></ProtectedRoute>} />
              <Route path="/dashboard" element={<ProtectedRoute><div>Dashboard</div></ProtectedRoute>} />
            </Routes>
          </Wrapper>
        </MemoryRouter>
      )
    }

    it('shows the company setup screen when membership is null', async () => {
      renderAt('/dashboard', null)
      expect(await screen.findByText('Firma einrichten')).toBeInTheDocument()
      expect(screen.queryByText('Dashboard')).not.toBeInTheDocument()
    })

    it('redirects an employee from a page their role may not see to /schedules', async () => {
      renderAt('/employees', { company_id: 1, company_name: 'C', role: 'EMPLOYEE', location_id: null, must_change_password: false })
      expect(await screen.findByText('Dienstplan Seite')).toBeInTheDocument()
      expect(screen.queryByText('Mitarbeiter Seite')).not.toBeInTheDocument()
    })

    it('waits for the server instead of asking to sign in again', async () => {
      localStorage.setItem('token', 'valid-token')
      vi.spyOn(api, 'get').mockRejectedValue({ response: { status: 502 } })
      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <Wrapper>
            <Routes>
              <Route path="/login" element={<div>Login Page</div>} />
              <Route path="/dashboard" element={<ProtectedRoute><div>Dashboard</div></ProtectedRoute>} />
            </Routes>
          </Wrapper>
        </MemoryRouter>
      )
      expect(await screen.findByText('Der Server ist gerade nicht erreichbar.')).toBeInTheDocument()
      expect(screen.queryByText('Login Page')).not.toBeInTheDocument()
    })

    it('lets a supervisor open employees', async () => {
      renderAt('/employees', { company_id: 1, company_name: 'C', role: 'SUPERVISOR', location_id: null, must_change_password: false })
      expect(await screen.findByText('Mitarbeiter Seite')).toBeInTheDocument()
    })
  })
})
