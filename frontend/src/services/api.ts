import axios from 'axios'

const api = axios.create({
  // A built app is served by the backend itself; only the dev server is separate.
  baseURL: import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8000/api' : '/api'),
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Token ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      // The shared tablet must stay on the time clock even if an old login expires.
      if (!['/login', '/kiosk', '/app', '/tap'].includes(window.location.pathname)) {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export function unwrapResults<T>(data: { results?: T[] } | T[]): T[] {
  return Array.isArray(data) ? data : (data.results ?? [])
}

/** Every row of a paginated endpoint, not only the first page. */
export async function fetchAll<T>(url: string, params?: Record<string, string | number>): Promise<T[]> {
  let res = await api.get(url, { params: { page_size: 200, ...params } })
  const rows = unwrapResults<T>(res.data)
  while (res.data?.next) {
    res = await api.get(res.data.next)
    rows.push(...unwrapResults<T>(res.data))
  }
  return rows
}

const FIELD_LABELS: Record<string, string> = {
  username: 'Benutzername', email: 'E-Mail', password: 'Passwort', new_password: 'Neues Passwort',
  new_password_confirm: 'Passwort wiederholen', old_password: 'Aktuelles Passwort', first_name: 'Vorname', last_name: 'Nachname',
  name: 'Name', address: 'Adresse', tax_id: 'Steuernummer', location: 'Standort', role: 'Rolle', pin: 'PIN',
  hourly_wage: 'Stundenlohn', max_hours_per_week: 'Soll-Stunden', contract_type: 'Vertragstyp',
  employee: 'Mitarbeiter', employee_id: 'Mitarbeiter', assigned_to_id: 'Zuständig', template: 'Checkliste', title: 'Titel',
  start_time: 'Beginn', end_time: 'Ende', clock_in: 'Kommen', clock_out: 'Gehen', break_minutes: 'Pause', reason: 'Grund',
  start_date: 'Startdatum', end_date: 'Enddatum',
}

// Turns a failed request into readable messages (DRF field errors or detail).
export function formatApiErrors(err: any, fallback = 'Fehler beim Speichern'): string[] {
  const data = err?.response?.data
  if (!data) return [fallback]
  if (typeof data === 'string') return [data]
  if (typeof data.detail === 'string') return [data.detail]
  return Object.entries(data).flatMap(([field, msgs]) =>
    (Array.isArray(msgs) ? msgs : [msgs]).map((m) => (field === 'non_field_errors' ? String(m) : `${FIELD_LABELS[field] ?? field}: ${m}`))
  )
}

export default api
