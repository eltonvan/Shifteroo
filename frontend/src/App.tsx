import { lazy, Suspense } from 'react'
import { Capacitor } from '@capacitor/core'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import ProtectedRoute from './components/ProtectedRoute'
import Landing from './pages/Landing'
import CookieNotice from './components/CookieNotice'
import ReadOnlyNotice from './components/ReadOnlyNotice'

const Impressum = lazy(() => import('./pages/Impressum'))
const Datenschutz = lazy(() => import('./pages/Datenschutz'))
const LegalText = lazy(() => import('./pages/LegalText'))
const MyApp = lazy(() => import('./pages/MyApp'))
const Kiosk = lazy(() => import('./pages/Kiosk'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const GoogleCallback = lazy(() => import('./pages/GoogleCallback'))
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
const Billing = lazy(() => import('./pages/Billing'))

// Pages without the sidebar.
const PUBLIC_PATHS = new Set([
  '/', '/login', '/register', '/forgot-password', '/reset-password', '/google-callback', '/kiosk', '/app', '/tap',
  '/impressum', '/datenschutz', '/agb', '/av-vertrag', '/anbieterwechsel', '/leistungen',
])

function PageFallback() {
  return <p className="text-stone-500">Laden...</p>
}

function App() {
  const location = useLocation()
  const isPublic = PUBLIC_PATHS.has(location.pathname)

  const routes = (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* The installed app is for staff only: no marketing page. */}
        <Route path="/" element={Capacitor.isNativePlatform() ? <Navigate to="/app" replace /> : <Landing />} />
        <Route path="/impressum" element={<Impressum />} />
        <Route path="/datenschutz" element={<Datenschutz />} />
        <Route path="/agb" element={<LegalText name="agb" />} />
        <Route path="/av-vertrag" element={<LegalText name="avv" />} />
        <Route path="/anbieterwechsel" element={<LegalText name="wechsel" />} />
        <Route path="/leistungen" element={<LegalText name="leistung" />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/google-callback" element={<GoogleCallback />} />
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
        <Route path="/task-manager" element={<ProtectedRoute><TaskManager /></ProtectedRoute>} />
        <Route path="/kiosk/devices" element={<ProtectedRoute><KioskDevices /></ProtectedRoute>} />
        <Route path="/kiosk/pairing" element={<ProtectedRoute><KioskPairing /></ProtectedRoute>} />
        <Route path="/todo-templates" element={<ProtectedRoute><TodoTemplates /></ProtectedRoute>} />
        <Route path="/todo-assignments" element={<ProtectedRoute><TodoAssignments /></ProtectedRoute>} />
        <Route path="/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )

  if (isPublic) {
    return <div className="min-h-screen bg-paper">{routes}<CookieNotice /></div>
  }

  return (
    <div className="min-h-screen bg-paper">
      <Sidebar />
      {/* min-w-0 and overflow: a wide table scrolls inside the page instead of stretching it. */}
      <main className="md:ml-64 min-w-0 p-4 md:p-8"><ReadOnlyNotice />{routes}</main>
      <CookieNotice />
    </div>
  )
}

export default App