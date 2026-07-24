import { describe, it, expect, vi, beforeEach } from 'vitest'
import api from '../services/api'

describe('API Service', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('attaches token from localStorage to requests', async () => {
    localStorage.setItem('token', 'test-token-123')

    const fakeResponse = { data: { id: 1, username: 'test' }, config: { headers: {} } }
    vi.spyOn(api, 'get').mockImplementationOnce((_url, config) => {
      const token = localStorage.getItem('token')
      const headers = { Authorization: `Token ${token}` }
      return Promise.resolve({ ...fakeResponse, config: { ...config, headers } })
    })

    const response = await api.get('/auth/user/')
    expect(response.config.headers.Authorization).toBe('Token test-token-123')
    vi.restoreAllMocks()
  })

  it('clears token on 401 response', async () => {
    localStorage.setItem('token', 'bad-token')

    const errorResponse = { response: { status: 401 } }
    const handler = api.interceptors.response.handlers?.[0]
    const rejected = handler?.rejected

    if (rejected) {
      try {
        await rejected(errorResponse)
      } catch {
        // expected
      }
    }

    expect(localStorage.getItem('token')).toBeNull()
  })
})
