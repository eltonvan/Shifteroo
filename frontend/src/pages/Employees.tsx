import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { unwrapResults } from '../services/api'

interface Employee {
  id: number
  user: { id: number; first_name: string; last_name: string; email: string; username: string }
  company: number
  location: number
  location_name: string
  role: string
  role_display: string
  contract_type: string
  contract_type_display: string
  max_hours_per_week: number
  hourly_wage: string
  minijob_monthly_cap: string
  must_change_password: boolean
  pin_set_at: string | null
}

const EMPTY_FORM = {
  first_name: '', last_name: '', email: '', username: '',
  password: '', contract_type: 'PART_TIME',
  hourly_wage: '14.00', max_hours_per_week: '30', pin: '',
}

const CONTRACT_LABELS: Record<string, string> = { FULL_TIME: 'Vollzeit', PART_TIME: 'Teilzeit', MINIJOB: 'Minijob' }

function generateOTP(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  let otp = ''
  for (let i = 0; i < 8; i++) otp += chars[Math.floor(Math.random() * chars.length)]
  return otp
}

export default function Employees() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [otpResult, setOtpResult] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [editId, setEditId] = useState<number | null>(null)

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => unwrapResults<Employee>((await api.get('/employees/')).data),
  })

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: async () => unwrapResults<{ id: number; name: string }>((await api.get('/locations/')).data),
  })

  const deleteMut = useMutation({
    mutationFn: (id: number) => api.delete(`/employees/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
  })

  const filtered = employees.filter((e) => {
    if (!search) return true
    const s = search.toLowerCase()
    const name = `${e.user.first_name} ${e.user.last_name}`.toLowerCase()
    return name.includes(s) || e.user.email.toLowerCase().includes(s) || e.role.toLowerCase().includes(s)
  })

  async function handleSave() {
    setSaving(true)
    setError('')
    setOtpResult(null)
    try {
      if (editId) {
        await api.patch(`/employees/${editId}/`, {
          contract_type: form.contract_type,
          hourly_wage: form.hourly_wage,
          max_hours_per_week: form.max_hours_per_week,
        })
      } else {
        const otp = generateOTP()
        const userRes = await api.post('/auth/register/', {
          username: form.username || form.email.split('@')[0],
          email: form.email,
          password: otp,
          password_confirm: otp,
          first_name: form.first_name,
          last_name: form.last_name,
        })
        const locId = locations.length > 0 ? locations[0].id : null
        if (!locId) { setError('Kein Standort verfügbar. Bitte zuerst einen Standort anlegen.'); setSaving(false); return }
        await api.post('/employees/', {
          user_id: userRes.data.user.id,
          company: employees.length > 0 ? employees[0].company : 1,
          location: locId,
          role: 'EMPLOYEE',
          contract_type: form.contract_type,
          max_hours_per_week: parseFloat(form.max_hours_per_week) || 30,
          hourly_wage: form.hourly_wage,
          minijob_monthly_cap: form.contract_type === 'MINIJOB' ? '538.00' : '0',
          pin: form.pin || '',
        })
        setOtpResult(otp)
      }
      queryClient.invalidateQueries({ queryKey: ['employees'] })
      if (!editId) return
      setShowAdd(false)
      setForm(EMPTY_FORM)
      setEditId(null)
    } catch (err: any) {
      setError(err?.response?.data ? JSON.stringify(err.response.data) : 'Fehler beim Speichern')
    } finally {
      setSaving(false)
    }
  }

  const initial = (name: string) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?'

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <h1 className="text-2xl font-bold">Mitarbeiter</h1>
        <button onClick={() => { setShowAdd(true); setEditId(null); setForm(EMPTY_FORM); setOtpResult(null); setError('') }}
          className="px-5 py-2.5 bg-lilac-800 text-white rounded-lg text-sm font-medium hover:bg-lilac-900">
          + Mitarbeiter einladen
        </button>
      </div>

      <div className="mb-4">
        <input type="text" placeholder="Name, E-Mail oder Rolle suchen..." value={search} onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
      </div>

      <div className="bg-white rounded-xl shadow overflow-hidden border border-gray-200">
        {isLoading ? (
          <div className="p-8 text-center text-gray-400">Lade Mitarbeiter...</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">E-Mail</th>
                <th className="px-4 py-3 font-medium">Rolle</th>
                <th className="px-4 py-3 font-medium">Vertrag</th>
                <th className="px-4 py-3 font-medium">Stundenlohn</th>
                <th className="px-4 py-3 font-medium">Soll-Stunden</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((emp) => {
                const name = `${emp.user.first_name} ${emp.user.last_name}`.trim() || emp.user.username
                return (
                  <tr key={emp.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="bg-lilac-100 rounded-full w-8 h-8 flex items-center justify-center text-xs font-bold text-lilac-800">{initial(name)}</div>
                        <span className="font-medium text-gray-800">{name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{emp.user.email}</td>
                    <td className="px-4 py-3"><span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">{emp.role_display}</span></td>
                    <td className="px-4 py-3 text-gray-600">{CONTRACT_LABELS[emp.contract_type] || emp.contract_type}</td>
                    <td className="px-4 py-3 text-gray-600">{emp.hourly_wage} €</td>
                    <td className="px-4 py-3 text-gray-600">{emp.max_hours_per_week}h/Woche</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${emp.must_change_password ? 'bg-yellow-100 text-yellow-700' : 'bg-lilac-100 text-lilac-800'}`}>
                        {emp.must_change_password ? 'Ausstehender Login' : 'Aktiv'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => { setEditId(emp.id); setForm({...EMPTY_FORM, contract_type: emp.contract_type, hourly_wage: emp.hourly_wage, max_hours_per_week: String(emp.max_hours_per_week) }); setShowAdd(true); setOtpResult(null); setError('') }}
                        className="text-lilac-800 hover:text-lilac-800 text-xs font-medium">Bearbeiten</button>
                      <button onClick={() => { if (confirm('Mitarbeiter wirklich löschen?')) deleteMut.mutate(emp.id) }}
                        className="ml-3 text-red-600 hover:text-red-800 text-xs font-medium">Löschen</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {!isLoading && filtered.length === 0 && <div className="p-8 text-center text-gray-400">Keine Mitarbeiter gefunden.</div>}
      </div>

      {/* Add / Edit Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg mb-4">{editId ? 'Mitarbeiter bearbeiten' : 'Mitarbeiter einladen'}</h3>

            {otpResult && (
              <div className="mb-4 p-4 bg-lilac-50 border border-lilac-200 rounded-lg">
                <p className="text-sm font-medium text-lilac-800 mb-1">Mitarbeiter erstellt!</p>
                <p className="text-xs text-lilac-800 mb-2">Einmalpasswort (OTP) – bitte an den Mitarbeiter weitergeben:</p>
                <code className="block bg-white border border-lilac-300 rounded px-3 py-2 text-lg font-mono font-bold text-lilac-800 text-center tracking-wider">{otpResult}</code>
                <p className="text-xs text-lilac-500 mt-2">Das Passwort muss beim ersten Login geändert werden.</p>
                <button onClick={() => { setShowAdd(false); setForm(EMPTY_FORM); setOtpResult(null) }}
                  className="mt-3 w-full py-2 bg-lilac-800 text-white rounded-lg text-sm font-medium hover:bg-lilac-900">Fertig</button>
              </div>
            )}

            {!otpResult && (
              <div className="space-y-3">
                {!editId && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Vorname</label>
                        <input type="text" value={form.first_name} onChange={(e) => setForm({...form, first_name: e.target.value})}
                          className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Nachname</label>
                        <input type="text" value={form.last_name} onChange={(e) => setForm({...form, last_name: e.target.value})}
                          className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">E-Mail</label>
                      <input type="email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})}
                        className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Vertragstyp</label>
                  <select value={form.contract_type} onChange={(e) => setForm({...form, contract_type: e.target.value})}
                    className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none">
                    <option value="FULL_TIME">Vollzeit</option>
                    <option value="PART_TIME">Teilzeit</option>
                    <option value="MINIJOB">Minijob</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Stundenlohn (€)</label>
                    <input type="number" step="0.01" value={form.hourly_wage} onChange={(e) => setForm({...form, hourly_wage: e.target.value})}
                      className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Soll-Stunden/Woche</label>
                    <input type="number" step="0.5" value={form.max_hours_per_week} onChange={(e) => setForm({...form, max_hours_per_week: e.target.value})}
                      className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
                  </div>
                </div>
                {!editId && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Kiosk-PIN (optional, 4-6 Ziffern)</label>
                    <input type="text" maxLength={6} value={form.pin} onChange={(e) => setForm({...form, pin: e.target.value.replace(/\D/g, '')})}
                      className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
                  </div>
                )}
                {error && <p className="text-red-600 text-xs bg-red-50 p-2 rounded">{error}</p>}
                <div className="flex justify-end gap-2 pt-2">
                  <button onClick={() => { setShowAdd(false); setEditId(null) }} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Abbrechen</button>
                  <button onClick={handleSave} disabled={saving}
                    className="px-4 py-2 text-sm bg-lilac-800 text-white rounded-lg hover:bg-lilac-900 disabled:opacity-50">
                    {saving ? 'Speichere...' : editId ? 'Speichern' : 'Einladen'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}