import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ForgotPassword from '../pages/ForgotPassword'
import ResetPassword from '../pages/ResetPassword'
import api from '../services/api'

vi.mock('../components/Captcha', () => ({ default: () => null }))

const at = (ui: React.ReactElement, url = '/') => render(<MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>)

describe('forgot password', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('asks for the email and shows the same neutral answer the server gives', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { message: 'Wenn zu dieser E-Mail-Adresse ein Konto existiert, haben wir einen Link gesendet.' } })
    at(<ForgotPassword />)
    await userEvent.type(screen.getByLabelText('E-Mail'), 'sam@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Link senden' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Wenn zu dieser E-Mail-Adresse')
    expect(post).toHaveBeenCalledWith('/auth/password-reset/', { email: 'sam@example.com', turnstile_token: '' })
  })

  it('shows an error when the server refuses (too many requests)', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 429, data: { detail: 'Zu viele Anfragen.' } } })
    at(<ForgotPassword />)
    await userEvent.type(screen.getByLabelText('E-Mail'), 'sam@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Link senden' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Zu viele Anfragen.')
  })
})

describe('reset password', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('sends the link values with the new password', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
    at(<ResetPassword />, '/reset-password?uid=MQ&token=abc-123')
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'Brand-new-pass-77')
    await userEvent.type(screen.getByLabelText('Passwort wiederholen'), 'Brand-new-pass-77')
    await userEvent.click(screen.getByRole('button', { name: 'Passwort speichern' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Passwort geändert'))
    expect(post).toHaveBeenCalledWith('/auth/password-reset/confirm/', {
      uid: 'MQ', token: 'abc-123', new_password: 'Brand-new-pass-77', new_password_confirm: 'Brand-new-pass-77',
    })
  })

  it('does not call the server when the two passwords differ', async () => {
    const post = vi.spyOn(api, 'post')
    at(<ResetPassword />, '/reset-password?uid=MQ&token=abc')
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'Brand-new-pass-77')
    await userEvent.type(screen.getByLabelText('Passwort wiederholen'), 'something else')
    await userEvent.click(screen.getByRole('button', { name: 'Passwort speichern' }))
    expect(screen.getByRole('alert')).toHaveTextContent('stimmen nicht überein')
    expect(post).not.toHaveBeenCalled()
  })

  it('offers a new link when the old one is expired', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 400, data: { token: ['Der Link ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen an.'] } } })
    at(<ResetPassword />, '/reset-password?uid=MQ&token=old')
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'Brand-new-pass-77')
    await userEvent.type(screen.getByLabelText('Passwort wiederholen'), 'Brand-new-pass-77')
    await userEvent.click(screen.getByRole('button', { name: 'Passwort speichern' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('abgelaufen')
    expect(screen.getByRole('link', { name: 'Neuen Link anfordern' })).toHaveAttribute('href', '/forgot-password')
  })

  it('explains an incomplete link', () => {
    at(<ResetPassword />, '/reset-password')
    expect(screen.getByRole('alert')).toHaveTextContent('unvollständig')
  })
})
