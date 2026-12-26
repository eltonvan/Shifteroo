import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../services/api'
import { AuthProvider } from '../contexts/AuthContext'
import SocialLogin from '../components/SocialLogin'
import GoogleCallback from '../pages/GoogleCallback'
import { finishGoogle, startGoogle } from '../services/google'

const CONFIG = { google_client_id: 'client', google_redirect_uri: 'https://example.test/google-callback' }

/** Starts a sign-in and pretends that Google sent the browser back. */
async function comeBack(signUp = false, answer = 'code=abc') {
  const state = new URL(await startGoogle(CONFIG, signUp, false)).searchParams.get('state')
  window.history.replaceState(null, '', `/google-callback?${answer}&state=${encodeURIComponent(state!)}`)
}

function openCallback() {
  render(
    <MemoryRouter initialEntries={['/google-callback']}>
      <AuthProvider>
        <Routes>
          <Route path="/google-callback" element={<GoogleCallback />} />
          <Route path="/dashboard" element={<p>Übersicht</p>} />
          <Route path="/login" element={<p>Anmeldeseite</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>)
}

describe('Google sign-in', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
  afterEach(() => { vi.restoreAllMocks(); window.history.replaceState(null, '', '/') })

  it('sends Google a challenge, never the verifier, and accepts the answer once', async () => {
    const url = new URL(await startGoogle(CONFIG, true, true))
    const saved = JSON.parse(sessionStorage.getItem('google-login')!)
    expect(url.origin).toBe('https://accounts.google.com')
    expect(url.searchParams.get('redirect_uri')).toBe(CONFIG.google_redirect_uri)
    expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/)
    expect(url.href).not.toContain(saved.code_verifier)
    const search = `?code=abc&state=${saved.state}`
    expect(finishGoogle(search)).toEqual({ code: 'abc', code_verifier: saved.code_verifier, sign_up: true, accept_terms: true })
    expect(finishGoogle(search)).toBeNull()
  })

  it('ignores an answer nobody here asked for', async () => {
    await startGoogle(CONFIG, false, false)
    expect(finishGoogle('?code=abc&state=foreign')).toBeNull()
  })

  it('shows the button only when the server has Google switched on', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: {} })
    const { unmount } = render(<SocialLogin />)
    await waitFor(() => expect(get).toHaveBeenCalled())
    expect(screen.queryByRole('button')).toBeNull()
    unmount()
    get.mockResolvedValue({ data: { ...CONFIG, terms_version: '2027-01' } })
    render(<SocialLogin signUp />)
    await userEvent.click(await screen.findByRole('button', { name: 'Mit Google registrieren' }))
    expect(screen.getByRole('alert')).toHaveTextContent('AGB')
    expect(sessionStorage.getItem('google-login')).toBeNull()
  })

  it('signs in and removes the code from the address', async () => {
    await comeBack()
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { token: 't', user: { id: 1 } } })
    vi.spyOn(api, 'get').mockResolvedValue({ data: { id: 1, membership: null } })
    openCallback()
    expect(await screen.findByText('Übersicht')).toBeInTheDocument()
    expect(post).toHaveBeenCalledWith('/auth/google/', expect.objectContaining({ code: 'abc', sign_up: false }))
    expect(window.location.search).toBe('')
    expect(localStorage.getItem('token')).toBe('t')
  })

  it('asks for the password once when the account exists already', async () => {
    await comeBack()
    const post = vi.spyOn(api, 'post')
      .mockRejectedValueOnce({ response: { status: 409, data: { code: 'link', detail: 'Es gibt schon ein Konto.', link_token: 'L' } } })
      .mockRejectedValueOnce({ response: { status: 400, data: { code: 'wrong_password', detail: 'Das Passwort ist falsch.' } } })
      .mockResolvedValueOnce({ data: { token: 't', user: { id: 1 } } })
    vi.spyOn(api, 'get').mockResolvedValue({ data: { id: 1, membership: null } })
    openCallback()
    await userEvent.type(await screen.findByLabelText('Passwort'), 'pw')
    await userEvent.click(screen.getByRole('button', { name: 'Verbinden und anmelden' }))
    expect(await screen.findByText('Das Passwort ist falsch.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Verbinden und anmelden' }))
    expect(await screen.findByText('Übersicht')).toBeInTheDocument()
    expect(post).toHaveBeenLastCalledWith('/auth/google/link/', { link_token: 'L', password: 'pw' })
  })

  it('points to the sign-up when there is no account, and back to the login after a cancel', async () => {
    await comeBack()
    vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 404, data: { code: 'no_account', detail: 'Noch kein Konto.' } } })
    openCallback()
    expect(await screen.findByRole('link', { name: 'Registrieren' })).toHaveAttribute('href', '/register')
    await comeBack(false, 'error=access_denied')
    openCallback()
    expect(await screen.findByText('Anmeldeseite')).toBeInTheDocument()
  })
})
