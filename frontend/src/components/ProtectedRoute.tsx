import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import ConnectionLost from './ConnectionLost'
import ForcePasswordChange from '../pages/ForcePasswordChange'
import CompanySetup from '../pages/CompanySetup'
import { canAccessPath } from '../services/access'
import type { ReactNode } from 'react'

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, token, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-stone-500">Lädt...</p>
      </div>
    )
  }

  if (!user && token) return <ConnectionLost />
  if (!user) {
    return <Navigate to="/login" replace />
  }

  // Strictly null: the account has no company yet. Undefined means not loaded, so no setup screen.
  if (user.membership === null) {
    return <CompanySetup />
  }

  if (user.membership?.must_change_password) {
    return <ForcePasswordChange />
  }

  if (!canAccessPath(user.membership?.role, location.pathname)) {
    return <Navigate to="/schedules" replace />
  }

  return <>{children}</>
}
