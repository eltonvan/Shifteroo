import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import api from '../services/api'

export default function Profile() {
  const { user, logout } = useAuth()
  const [tab, setTab] = useState<'info' | 'password'>('info')
  const [passForm, setPassForm] = useState({ old_password: '', new_password: '', new_confirm: '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  const changeMut = useMutation({
    mutationFn: (data: { old_password: string; new_password: string }) => api.post('/auth/change-password/', data),
  })

  async function handlePassword() {
    setMsg('')
    setErr('')
    if (passForm.new_password !== passForm.new_confirm) {
      setErr('Passwörter stimmen nicht überein')
      return
    }
    setSaving(true)
    try {
      await changeMut.mutateAsync({ old_password: passForm.old_password, new_password: passForm.new_password })
      setMsg('Passwort erfolgreich geändert')
      setPassForm({ old_password: '', new_password: '', new_confirm: '' })
    } catch (e: any) {
      setErr(e?.response?.data?.old_password?.[0] || e?.response?.data?.detail || 'Fehler')
    } finally {
      setSaving(false)
    }
  }

  if (!user) return null

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold mb-6">Profil</h1>

      <div className="flex gap-1 mb-6 border-b">
        {(['info', 'password'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-lilac-800 text-lilac-800' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t === 'info' ? 'Persönliche Daten' : 'Passwort ändern'}
          </button>
        ))}
      </div>

      {tab === 'info' && (
        <div className="bg-white rounded-xl border p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-gray-500">Vorname</label>
              <p className="font-medium text-gray-800">{user.first_name || '—'}</p>
            </div>
            <div>
              <label className="text-xs text-gray-500">Nachname</label>
              <p className="font-medium text-gray-800">{user.last_name || '—'}</p>
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500">Benutzername</label>
            <p className="font-medium text-gray-800">{user.username}</p>
          </div>
          <div>
            <label className="text-xs text-gray-500">E-Mail</label>
            <p className="font-medium text-gray-800">{user.email}</p>
          </div>
          <button onClick={logout} className="text-sm text-red-600 hover:text-red-800 font-medium">Abmelden</button>
        </div>
      )}

      {tab === 'password' && (
        <div className="bg-white rounded-xl border p-6 space-y-4">
          {msg && <div className="p-3 bg-lilac-50 text-lilac-800 rounded-lg text-sm">{msg}</div>}
          {err && <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm">{err}</div>}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Aktuelles Passwort</label>
            <input type="password" value={passForm.old_password} onChange={(e) => setPassForm({...passForm, old_password: e.target.value})}
              className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Neues Passwort</label>
            <input type="password" value={passForm.new_password} onChange={(e) => setPassForm({...passForm, new_password: e.target.value})}
              className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Neues Passwort bestätigen</label>
            <input type="password" value={passForm.new_confirm} onChange={(e) => setPassForm({...passForm, new_confirm: e.target.value})}
              className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
          </div>
          <button onClick={handlePassword} disabled={saving}
            className="px-5 py-2 bg-lilac-800 text-white rounded-lg text-sm font-medium hover:bg-lilac-900 disabled:opacity-50">
            {saving ? 'Speichere...' : 'Passwort ändern'}
          </button>
        </div>
      )}
    </div>
  )
}