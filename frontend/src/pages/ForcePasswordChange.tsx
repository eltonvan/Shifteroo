import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import api, { formatApiErrors } from '../services/api'

export default function ForcePasswordChange() {
  const [newPassword, setNewPassword] = useState('')
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const { refreshUser, logout } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrors([])
    setSaving(true)
    try {
      await api.post('/auth/force-change-password/', {
        new_password: newPassword,
        new_password_confirm: newPasswordConfirm,
      })
      await refreshUser()
    } catch (err: any) {
      setErrors(formatApiErrors(err, 'Passwort konnte nicht geändert werden'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center justify-center min-h-[80vh] bg-paper">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card p-8">
        <div className="flex justify-center mb-6">
          <div className="bg-accent text-white w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-xl">S</div>
        </div>
        <h1 className="text-2xl font-extrabold mb-2 text-center text-ink">Passwort ändern</h1>
        <p className="text-sm text-ink/50 text-center mb-6">Bitte lege vor der ersten Nutzung ein neues Passwort fest.</p>
        {errors.length > 0 && (
          <div className="bg-red-50 text-red-600 p-3 rounded-xl mb-4 text-sm space-y-1">
            {errors.map((msg, i) => <p key={i}>{msg}</p>)}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="force-new-password" className="block text-sm font-medium text-ink/70 mb-1">Neues Passwort</label>
            <input id="force-new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
              className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
          </div>
          <div>
            <label htmlFor="force-new-password-confirm" className="block text-sm font-medium text-ink/70 mb-1">Passwort bestätigen</label>
            <input id="force-new-password-confirm" type="password" autoComplete="new-password" value={newPasswordConfirm} onChange={(e) => setNewPasswordConfirm(e.target.value)}
              className="w-full border border-hairline rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-muted focus:border-muted focus:outline-none transition-colors" required />
          </div>
          <button type="submit" disabled={saving}
            className="w-full py-3 bg-accent text-white border border-accent hover:bg-ink rounded-full font-bold transition-all hover:scale-[1.02] disabled:opacity-50">
            {saving ? 'Speichere...' : 'Passwort ändern'}
          </button>
        </form>
        <p className="text-center text-sm text-ink/50 mt-4">
          <button type="button" onClick={() => { logout(); navigate('/login') }}
            className="text-red-600 hover:text-red-800 font-semibold transition-colors">Abmelden</button>
        </p>
      </div>
    </div>
  )
}
