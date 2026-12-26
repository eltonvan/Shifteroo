import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'
import api from '../services/api'
import { queryClient } from '../services/queryClient'
import type { GoogleReturn } from '../services/google'

interface Membership {
  company_id: number
  company_name: string
  role: 'OWNER' | 'SUPERVISOR' | 'EMPLOYEE'
  location_id: number | null
  must_change_password: boolean
  // After the trial without a subscription.
  read_only?: boolean
}

interface User {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  // undefined = not loaded yet (unknown), null = no company yet (setup needed)
  membership?: Membership | null
}

interface AuthContextType {
  user: User | null
  token: string | null
  login: (username: string, password: string) => Promise<void>
  register: (data: RegisterData) => Promise<void>
  loginWithGoogle: (back: GoogleReturn) => Promise<void>
  /** Connects Google to an existing account with its password, and signs in. */
  linkGoogle: (linkToken: string, password: string) => Promise<void>
  logout: () => void
  refreshUser: () => Promise<void>
  isLoading: boolean
}

interface RegisterData {
  accept_terms?: boolean
  username: string
  email: string
  password: string
  password_confirm: string
  first_name: string
  last_name: string
  turnstile_token?: string
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'))
  const [isLoading, setIsLoading] = useState(true)

  const forgetSession = () => {
    localStorage.removeItem('token')
    setToken(null)
    setUser(null)
    // The next person on this computer must not see what was loaded for this one.
    queryClient.clear()
  }

  // Only the server saying "not signed in" ends a session. No connection, a restart after an
  // update or too many requests say nothing about the login.
  const forgetIfRejected = (err: any) => {
    if (err?.response?.status === 401) forgetSession()
  }

  const refreshUser = async () => {
    try {
      const res = await api.get('/auth/user/')
      setUser(res.data)
    } catch (err) {
      forgetIfRejected(err)
      throw err
    }
  }

  useEffect(() => {
    if (token) {
      api.get('/auth/user/')
        .then((res) => setUser(res.data))
        .catch(forgetIfRejected)
        .finally(() => setIsLoading(false))
    } else {
      setIsLoading(false)
    }
    // Only on mount: login/register/google set the token and load the user themselves.
  }, [])

  // Sets the session from an auth response, then loads /auth/user/ so membership is populated.
  // If that request fails, keep the user from the auth response (membership stays unknown/undefined).
  const startSession = async (newToken: string, authUser: Omit<User, 'membership'> & { membership?: Membership | null }) => {
    queryClient.clear()
    localStorage.setItem('token', newToken)
    setToken(newToken)
    setUser({ ...authUser, membership: authUser.membership })
    await refreshUser().catch(() => {})
  }

  const login = async (username: string, password: string) => {
    const res = await api.post('/auth/login/', { username, password })
    await startSession(res.data.token, res.data.user)
  }

  const register = async (data: RegisterData) => {
    const res = await api.post('/auth/register/', data)
    await startSession(res.data.token, res.data.user)
  }

  const loginWithGoogle = async (back: GoogleReturn) => {
    const res = await api.post('/auth/google/', back)
    await startSession(res.data.token, res.data.user)
  }

  const linkGoogle = async (linkToken: string, password: string) => {
    const res = await api.post('/auth/google/link/', { link_token: linkToken, password })
    await startSession(res.data.token, res.data.user)
  }

  const logout = () => {
    api.post('/auth/logout/').catch(() => {})
    forgetSession()
  }

  return (
    <AuthContext.Provider value={{ user, token, login, register, loginWithGoogle, linkGoogle, logout, refreshUser, isLoading }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
