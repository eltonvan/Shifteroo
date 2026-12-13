import { lazy, Suspense } from 'react'
import { Capacitor } from '@capacitor/core'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import ProtectedRoute from './components/ProtectedRoute'
import Landing from './pages/Landing'

const MyApp = lazy(() => import('./pages/MyApp'))
const Kiosk = lazy(() => import('./pages/Kiosk'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Timesheets = lazy(() => import('./pages/Timesheets'))
const Schedule = lazy(() => import('./pages/Schedule'))
const Employees = lazy(() => import('./pages/Employees'))
const Reports = lazy(() => import('./pages/Reports'))
const Locations = lazy(() => import('./pages/Locations'))
const Profile = lazy(() => import('./pages/Profile'))
const TaskManager = lazy(() => import('./pages/TaskManager'))
const KioskDevices = lazy(() => import('./pages/KioskDevices'))
const KioskPairing = lazy(() => import('./pages/KioskPairing'))
const TodoTemplates = lazy(() => import('./pages/TodoTemplates'))
const TodoAssignments = lazy(() => import('./pages/TodoAssignments'))
const HRDocuments = lazy(() => import('./pages/HRDocuments'))
const HROnboarding = lazy(() => import('./pages/HROnboarding'))
const HRRetirement = lazy(() => import('./pages/HRRetirement'))
const HRHealthInsurance = lazy(() => import('./pages/HRHealthInsurance'))
const SettingsLayout = lazy(() => import('./pages/Settings/SettingsLayout'))
const SettingsForm = lazy(() => import('./pages/Settings/SettingsForm'))
const ComingSoon = lazy(() => import('./pages/ComingSoon'))

function PageFallback() {
  return <p className="text-stone-500">Laden...</p>
}

function App() {
  const location = useLocation()
  const isPublic = location.pathname === '/' || location.pathname === '/login' || location.pathname === '/register' || ['/kiosk', '/app', '/tap'].includes(location.pathname)

  const routes = (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* The installed app is for staff only: no marketing page. */}
        <Route path="/" element={Capacitor.isNativePlatform() ? <Navigate to="/app" replace /> : <Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/kiosk" element={<Kiosk />} />
        <Route path="/app" element={<MyApp />} />
        <Route path="/tap" element={<MyApp />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/schedules" element={<ProtectedRoute><Schedule /></ProtectedRoute>} />
        <Route path="/schedule" element={<Navigate to="/schedules" replace />} />
        <Route path="/employees" element={<ProtectedRoute><Employees /></ProtectedRoute>} />
        <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
        <Route path="/locations" element={<ProtectedRoute><Locations /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/timesheets" element={<ProtectedRoute><Timesheets /></ProtectedRoute>} />
        <Route path="/my-week" element={<Navigate to="/app" replace />} />
        <Route path="/roster" element={<ProtectedRoute><ComingSoon title="Roster List" description="Mitarbeiterliste in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/wages" element={<ProtectedRoute><ComingSoon title="Wages" description="Lohn- und Gehaltsübersicht in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/contracts" element={<ProtectedRoute><ComingSoon title="Contract Types" description="Vertragstypen in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/time-off" element={<ProtectedRoute><ComingSoon title="Time Off" description="Urlaubsanträge in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/my-availability" element={<ProtectedRoute><ComingSoon title="My Availability" description="Bevorzugte Arbeitszeiten in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/team-availability" element={<ProtectedRoute><ComingSoon title="Team Availability" description="Team-Verfügbarkeit in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/hire" element={<ProtectedRoute><ComingSoon title="Hire" description="Stellenausschreibungen in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/documents" element={<ProtectedRoute><HRDocuments /></ProtectedRoute>} />
        <Route path="/onboarding" element={<ProtectedRoute><HROnboarding /></ProtectedRoute>} />
        <Route path="/retirement" element={<ProtectedRoute><HRRetirement /></ProtectedRoute>} />
        <Route path="/health-insurance" element={<ProtectedRoute><HRHealthInsurance /></ProtectedRoute>} />
        <Route path="/task-manager" element={<ProtectedRoute><TaskManager /></ProtectedRoute>} />
        <Route path="/manager-log" element={<ProtectedRoute><ComingSoon title="Manager Log" description="Manager-Notizen in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/kiosk/devices" element={<ProtectedRoute><KioskDevices /></ProtectedRoute>} />
        <Route path="/kiosk/pairing" element={<ProtectedRoute><KioskPairing /></ProtectedRoute>} />
        <Route path="/todo-templates" element={<ProtectedRoute><TodoTemplates /></ProtectedRoute>} />
        <Route path="/todo-assignments" element={<ProtectedRoute><TodoAssignments /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><SettingsLayout /></ProtectedRoute>}>
          <Route path="*" element={<SettingsForm />} />
          <Route index element={<Navigate to="location/basic-info" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )

  if (isPublic) {
    return <div className="min-h-screen bg-paper">{routes}</div>
  }

  return (
    <div className="flex min-h-screen bg-paper">
      <Sidebar />
      <main className="ml-64 flex-1 p-8">{routes}</main>
    </div>
  )
}

export default App