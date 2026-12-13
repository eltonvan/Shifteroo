import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api',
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
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export function unwrapResults<T>(data: { results?: T[] } | T[]): T[] {
  return Array.isArray(data) ? data : (data.results ?? [])
}

// Turns a failed request into readable messages (DRF field errors or detail).
export function formatApiErrors(err: any, fallback = 'Fehler beim Speichern'): string[] {
  const data = err?.response?.data
  if (!data) return [fallback]
  if (typeof data === 'string') return [data]
  if (typeof data.detail === 'string') return [data.detail]
  return Object.entries(data).flatMap(([field, msgs]) =>
    (Array.isArray(msgs) ? msgs : [msgs]).map((m) => (field === 'non_field_errors' ? String(m) : `${field}: ${m}`))
  )
}

export default api
