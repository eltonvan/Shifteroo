import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import ForcePasswordChange from '../pages/ForcePasswordChange'
import type { ReactNode } from 'react'

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-stone-500">Ladt...</p>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (user.membership?.must_change_password) {
    return <ForcePasswordChange />
  }

  return <>{children}</>
}
