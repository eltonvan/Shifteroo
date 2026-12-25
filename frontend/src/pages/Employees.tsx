import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api, { formatApiErrors } from '../services/api'
import { personName, useEmployees, useLocations, type Employee } from '../services/lists'
import { useAuth } from '../contexts/AuthContext'

const EMPTY_FORM = {
  first_name: '', last_name: '', email: '', role: 'EMPLOYEE', location: 0,
  contract_type: 'PART_TIME',
  hourly_wage: '', max_hours_per_week: '30', pin: '',
}

const ROLE_LABELS: Record<string, string> = { OWNER: 'Inhaber', SUPERVISOR: 'Schichtleitung', EMPLOYEE: 'Mitarbeiter' }
const CONTRACT_LABELS: Record<string, string> = { FULL_TIME: 'Vollzeit', PART_TIME: 'Teilzeit', MINIJOB: 'Minijob' }

export default function Employees() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const role = user?.membership?.role
  const isOwner = role === 'OWNER'
  const canManage = isOwner || role === 'SUPERVISOR'
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [otpResult, setOtpResult] = useState<string | null>(null)
  const [resetResult, setResetResult] = useState<{ name: string; password: string } | null>(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [editId, setEditId] = useState<number | null>(null)

  const { data: employees = [], isLoading } = useEmployees()
  const { data: locations = [] } = useLocations()

  const resetMut = useMutation({
    mutationFn: async (emp: Employee) => ({
      name: personName(emp.user),
      password: (await api.post(`/employees/${emp.id}/reset-password/`)).data.one_time_password as string,
    }),
    onSuccess: (result) => { setActionError(''); setResetResult(result); queryClient.invalidateQueries({ queryKey: ['employees'] }) },
    onError: (err) => setActionError(formatApiErrors(err, 'Zurücksetzen fehlgeschlagen').join(' · ')),
  })

  const deactivateMut = useMutation({
    mutationFn: (id: number) => api.post(`/employees/${id}/deactivate/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] })
      queryClient.invalidateQueries({ queryKey: ['shifts'] })
    },
    onError: (err) => setActionError(formatApiErrors(err, 'Deaktivieren fehlgeschlagen').join(' · ')),
  })

  const reactivateMut = useMutation({
    mutationFn: (id: number) => api.post(`/employees/${id}/reactivate/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
    onError: (err) => setActionError(formatApiErrors(err, 'Reaktivieren fehlgeschlagen').join(' · ')),
  })

  const editing = employees.find((e) => e.id === editId)
  const filtered = employees.filter((e) => {
    if (!search) return true
    const s = search.toLowerCase()
    const name = `${e.user.first_name} ${e.user.last_name}`.toLowerCase()
    return name.includes(s) || e.user.email.toLowerCase().includes(s) || ROLE_LABELS[e.role].toLowerCase().includes(s) || e.location_name.toLowerCase().includes(s)
  })

  async function handleSave() {
    if (form.pin && form.pin.length !== 6) {
      setError('Die PIN muss genau 6 Ziffern haben.')
      return
    }
    setSaving(true)
    setError('')
    setOtpResult(null)
    try {
      const pinPayload = form.pin ? { pin: form.pin } : {}
      if (editId) {
        const payload = isOwner
          ? {
              location: form.location,
              // Nobody changes their own role.
              ...(editing?.user.id === user?.id ? {} : { role: form.role }),
              contract_type: form.contract_type,
              hourly_wage: form.hourly_wage,
              max_hours_per_week: form.max_hours_per_week,
              ...pinPayload,
            }
          : pinPayload
        await api.patch(`/employees/${editId}/`, payload)
      } else {
        if (!locations.length) { setError('Kein Standort verfügbar. Bitte zuerst einen Standort anlegen.'); setSaving(false); return }
        const res = await api.post('/employees/invite/', {
          email: form.email,
          first_name: form.first_name,
          last_name: form.last_name,
          contract_type: form.contract_type,
          ...pinPayload,
          ...(isOwner ? { location: form.location || locations[0].id, role: form.role, ...(form.hourly_wage ? { hourly_wage: form.hourly_wage } : {}), max_hours_per_week: parseFloat(form.max_hours_per_week) || 30 } : {}),
        })
        setOtpResult(res.data.one_time_password)
      }
      queryClient.invalidateQueries({ queryKey: ['employees'] })
      if (!editId) return
      setShowAdd(false)
      setForm(EMPTY_FORM)
      setEditId(null)
    } catch (err: any) {
      setError(formatApiErrors(err).join(' · '))
    } finally {
      setSaving(false)
    }
  }

  function handleToggleActive(emp: Employee) {
    const name = personName(emp.user)
    setActionError('')
    if (emp.is_active) {
      if (confirm(`${name} wirklich deaktivieren? Der Zugang wird gesperrt, und alle künftigen Schichten werden aus dem Dienstplan gelöscht.`)) deactivateMut.mutate(emp.id)
    } else {
      reactivateMut.mutate(emp.id)
    }
  }

  const initial = (name: string) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?'

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <h1 className="text-2xl font-bold">Mitarbeiter</h1>
        {canManage && (
          <button onClick={() => { setShowAdd(true); setEditId(null); setForm(EMPTY_FORM); setOtpResult(null); setError('') }}
            className="px-5 py-2.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink">
            + Mitarbeiter einladen
          </button>
        )}
      </div>

      <div className="mb-4">
        <input type="text" placeholder="Name, E-Mail oder Rolle suchen..." value={search} onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
      </div>

      {actionError && <p className="text-red-600 text-xs bg-red-50 p-2 rounded mb-4">{actionError}</p>}

      <div className="bg-white rounded-xl shadow overflow-hidden border border-stone-200">
        {isLoading ? (
          <div className="p-8 text-center text-stone-400">Lade Mitarbeiter...</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-stone-50 text-left text-stone-500">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">E-Mail</th>
                <th className="px-4 py-3 font-medium">Rolle</th>
                <th className="px-4 py-3 font-medium">Standort</th>
                <th className="px-4 py-3 font-medium">Vertrag</th>
                {isOwner && <th className="px-4 py-3 font-medium">Stundenlohn</th>}
                <th className="px-4 py-3 font-medium">Soll-Stunden</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((emp) => {
                const name = personName(emp.user)
                return (
                  <tr key={emp.id} className="hover:bg-stone-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="bg-wash rounded-full w-8 h-8 flex items-center justify-center text-xs font-bold text-accent">{initial(name)}</div>
                        <span className="font-medium text-stone-800">{name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-stone-600">{emp.user.email}</td>
                    <td className="px-4 py-3"><span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">{ROLE_LABELS[emp.role]}</span></td>
                    <td className="px-4 py-3 text-stone-600">{emp.location_name}</td>
                    <td className="px-4 py-3 text-stone-600">{CONTRACT_LABELS[emp.contract_type] || emp.contract_type}</td>
                    {isOwner && <td className="px-4 py-3 text-stone-600">{emp.hourly_wage} €</td>}
                    <td className="px-4 py-3 text-stone-600">{emp.max_hours_per_week}h/Woche</td>
                    <td className="px-4 py-3">
                      {!emp.is_active ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700">Deaktiviert</span>
                      ) : (
                        <span className={`text-xs px-2 py-0.5 rounded-full ${emp.must_change_password ? 'bg-yellow-100 text-yellow-700' : 'bg-wash text-accent'}`}>
                          {emp.must_change_password ? 'Ausstehender Login' : 'Aktiv'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {(isOwner || (canManage && emp.role === 'EMPLOYEE')) && (
                        <button onClick={() => { setEditId(emp.id); setForm({...EMPTY_FORM, role: emp.role, location: emp.location, contract_type: emp.contract_type, hourly_wage: emp.hourly_wage ?? EMPTY_FORM.hourly_wage, max_hours_per_week: String(emp.max_hours_per_week)}); setShowAdd(true); setOtpResult(null); setError('') }}
                          className="text-accent hover:text-accent text-xs font-medium">Bearbeiten</button>
                      )}
                      {emp.is_active && (isOwner || emp.role === 'EMPLOYEE') && emp.user.id !== user?.id && (
                        <button onClick={() => { if (window.confirm(`Passwort von ${emp.user.first_name || emp.user.username} zurücksetzen? Alle Geräte werden abgemeldet.`)) resetMut.mutate(emp) }}
                          className="ml-3 text-xs font-medium text-accent hover:underline">Passwort zurücksetzen</button>
                      )}
                      {isOwner && (
                        <button onClick={() => handleToggleActive(emp)}
                          className={`ml-3 text-xs font-medium ${emp.is_active ? 'text-red-600 hover:text-red-800' : 'text-accent hover:text-accent'}`}>
                          {emp.is_active ? 'Deaktivieren' : 'Reaktivieren'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {!isLoading && filtered.length === 0 && <div className="p-8 text-center text-stone-400">Keine Mitarbeiter gefunden.</div>}
      </div>

      {resetResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setResetResult(null)}>
          <div role="dialog" aria-label="Neues Einmalpasswort" className="bg-white rounded-2xl shadow-cardHover w-full max-w-sm p-6 mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg mb-2">Neues Einmalpasswort</h3>
            <p className="text-sm text-stone-600 mb-3">Für {resetResult.name}. Bitte persönlich weitergeben – es wird nicht erneut angezeigt.</p>
            <code className="block bg-paper border border-hairline rounded px-3 py-2 text-lg font-mono font-bold text-accent text-center tracking-wider">{resetResult.password}</code>
            <p className="text-xs text-terracotta mt-2">Beim nächsten Login muss ein eigenes Passwort gewählt werden.</p>
            <button onClick={() => setResetResult(null)} className="mt-4 w-full py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink">Fertig</button>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-2xl shadow-cardHover w-full max-w-md p-6 mx-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg mb-4">{editId ? 'Mitarbeiter bearbeiten' : 'Mitarbeiter einladen'}</h3>

            {otpResult && (
              <div className="mb-4 p-4 bg-paper border border-hairline rounded-lg">
                <p className="text-sm font-medium text-accent mb-1">Mitarbeiter erstellt!</p>
                <p className="text-xs text-accent mb-2">Einmalpasswort (OTP) – bitte an den Mitarbeiter weitergeben:</p>
                <code className="block bg-white border border-hairline rounded px-3 py-2 text-lg font-mono font-bold text-accent text-center tracking-wider">{otpResult}</code>
                <p className="text-xs text-terracotta mt-2">Das Passwort muss beim ersten Login geändert werden.</p>
                <button onClick={() => { setShowAdd(false); setForm(EMPTY_FORM); setOtpResult(null) }}
                  className="mt-3 w-full py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink">Fertig</button>
              </div>
            )}

            {!otpResult && (
              <div className="space-y-3">
                {!editId && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Vorname</label>
                        <input type="text" value={form.first_name} onChange={(e) => setForm({...form, first_name: e.target.value})}
                          className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Nachname</label>
                        <input type="text" value={form.last_name} onChange={(e) => setForm({...form, last_name: e.target.value})}
                          className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">E-Mail</label>
                      <input type="email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})}
                        className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
                    </div>
                  </>
                )}
                {isOwner && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="employee-location" className="block text-xs font-medium text-stone-700 mb-1">Standort</label>
                      <select id="employee-location" value={form.location || locations[0]?.id} onChange={(e) => setForm({...form, location: Number(e.target.value)})}
                        className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none">
                        {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="employee-role" className="block text-xs font-medium text-stone-700 mb-1">Rolle</label>
                      <select id="employee-role" value={form.role} disabled={!!editing && editing.user.id === user?.id} onChange={(e) => setForm({...form, role: e.target.value})}
                        className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none disabled:opacity-60">
                        {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </div>
                  </div>
                )}
                {(!editId || isOwner) && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Vertragstyp</label>
                    <select value={form.contract_type} onChange={(e) => setForm({...form, contract_type: e.target.value})}
                      className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none">
                      <option value="FULL_TIME">Vollzeit</option>
                      <option value="PART_TIME">Teilzeit</option>
                      <option value="MINIJOB">Minijob</option>
                    </select>
                  </div>
                )}
                {isOwner && (
                  <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Stundenlohn (€)</label>
                        <input type="number" step="0.01" placeholder="gesetzlicher Mindestlohn" value={form.hourly_wage} onChange={(e) => setForm({...form, hourly_wage: e.target.value})}
                          className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
                      </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Soll-Stunden/Woche</label>
                      <input type="number" step="0.5" value={form.max_hours_per_week} onChange={(e) => setForm({...form, max_hours_per_week: e.target.value})}
                        className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Kiosk-PIN (optional, genau 6 Ziffern)</label>
                  <input type="text" inputMode="numeric" maxLength={6} value={form.pin} onChange={(e) => setForm({...form, pin: e.target.value.replace(/\D/g, '')})}
                    className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-muted focus:outline-none" />
                </div>
                {error && <p className="text-red-600 text-xs bg-red-50 p-2 rounded">{error}</p>}
                <div className="flex justify-end gap-2 pt-2">
                  <button onClick={() => { setShowAdd(false); setEditId(null) }} className="px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 rounded-lg">Abbrechen</button>
                  <button onClick={handleSave} disabled={saving}
                    className="px-4 py-2 text-sm bg-accent text-white rounded-lg hover:bg-ink disabled:opacity-50">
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
