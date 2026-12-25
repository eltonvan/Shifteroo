import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { AuthProvider, useAuth } from '../contexts/AuthContext'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { queryClient as appData } from '../services/queryClient'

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

beforeEach(() => {
  localStorage.clear()
})

describe('AuthContext', () => {
  it('starts with no user and no token', () => {
    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })
    expect(result.current.user).toBeNull()
    expect(result.current.token).toBeNull()
  })

  it('login stores token and sets user', async () => {
    const fakeUser = { id: 1, username: 'testuser', email: 'test@example.com', first_name: 'Test', last_name: 'User' }
    const fakeToken = 'abc123'

    const api = await import('../services/api')
    const mockPost = vi.spyOn(api.default, 'post').mockResolvedValueOnce(
      { data: { token: fakeToken, user: fakeUser } }
    )
    // Stub /auth/user/ so the test does not depend on a backend answering on localhost.
    const mockGet = vi.spyOn(api.default, 'get').mockRejectedValueOnce(new Error('offline'))

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })

    await act(async () => {
      await result.current.login('testuser', 'testpass123')
    })

    expect(result.current.token).toBe(fakeToken)
    expect(result.current.user?.username).toBe('testuser')
    // Failed /auth/user/ leaves membership unknown (undefined), not null.
    expect(result.current.user?.membership).toBeUndefined()
    expect(localStorage.getItem('token')).toBe(fakeToken)

    mockPost.mockRestore()
    mockGet.mockRestore()
  })

  it('login failure throws error', async () => {
    const api = await import('../services/api')
    vi.spyOn(api.default, 'post').mockRejectedValueOnce(
      { response: { data: { non_field_errors: ['Invalid credentials'] }, status: 400 } }
    )

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })

    await act(async () => {
      try {
        await result.current.login('baduser', 'badpass')
      } catch (e) {
        // expected
      }
    })

    expect(result.current.user).toBeNull()
    expect(result.current.token).toBeNull()

    vi.restoreAllMocks()
  })

  it('logout clears token and user', async () => {
    localStorage.setItem('token', 'existing-token')

    const api = await import('../services/api')
    vi.spyOn(api.default, 'get').mockResolvedValueOnce(
      { data: { id: 1, username: 'u' } }
    )
    vi.spyOn(api.default, 'post').mockResolvedValueOnce({})

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    act(() => {
      result.current.logout()
    })

    expect(result.current.token).toBeNull()
    expect(result.current.user).toBeNull()
    expect(localStorage.getItem('token')).toBeNull()

    vi.restoreAllMocks()
  })

  it('loads user from stored token on mount', async () => {
    localStorage.setItem('token', 'valid-token')
    const fakeUser = { id: 1, username: 'stored', email: '', first_name: '', last_name: '' }

    const api = await import('../services/api')
    vi.spyOn(api.default, 'get').mockResolvedValueOnce(
      { data: fakeUser }
    )

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.user?.username).toBe('stored')
    vi.restoreAllMocks()
  })

  it('clears invalid token on mount', async () => {
    localStorage.setItem('token', 'invalid-token')

    const api = await import('../services/api')
    vi.spyOn(api.default, 'get').mockRejectedValueOnce(
      { response: { status: 401 } }
    )

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.token).toBeNull()
    expect(localStorage.getItem('token')).toBeNull()
    vi.restoreAllMocks()
  })

  it.each([502, 429, undefined])('keeps the login when the server answers %s instead of "not signed in"', async (status) => {
    localStorage.setItem('token', 'good-token')
    const api = await import('../services/api')
    vi.spyOn(api.default, 'get').mockRejectedValueOnce(status ? { response: { status } } : new Error('Network Error'))

    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    expect(result.current.token).toBe('good-token')
    expect(localStorage.getItem('token')).toBe('good-token')
    vi.restoreAllMocks()
  })

  it('drops loaded data on sign-out, so the next person does not see it', async () => {
    const api = await import('../services/api')
    vi.spyOn(api.default, 'post').mockResolvedValue({})
    const { result } = renderHook(() => useAuth(), { wrapper: Wrapper })
    appData.setQueryData(['employees'], [{ hourly_wage: '18.00' }])

    act(() => result.current.logout())

    expect(appData.getQueryData(['employees'])).toBeUndefined()
    vi.restoreAllMocks()
  })
})
