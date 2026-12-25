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
const ComingSoon = lazy(() => import('./pages/ComingSoon'))

function PageFallback() {
  return <p className="text-stone-500">Laden...</p>
}

function App() {
  const location = useLocation()
  const isPublic = location.pathname === '/' || location.pathname === '/login' || location.pathname === '/register' || location.pathname === '/forgot-password' || location.pathname === '/reset-password' || ['/kiosk', '/app', '/tap', '/impressum', '/datenschutz', '/agb', '/av-vertrag', '/anbieterwechsel', '/leistungen'].includes(location.pathname)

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
        <Route path="/documents" element={<ProtectedRoute><ComingSoon title="Documents" description="Dokumente in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/onboarding" element={<ProtectedRoute><ComingSoon title="New Hire Onboarding" description="Onboarding in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/retirement" element={<ProtectedRoute><ComingSoon title="Retirement" description="Altersvorsorge in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/health-insurance" element={<ProtectedRoute><ComingSoon title="Health Insurance" description="Krankenversicherung in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/task-manager" element={<ProtectedRoute><TaskManager /></ProtectedRoute>} />
        <Route path="/manager-log" element={<ProtectedRoute><ComingSoon title="Manager Log" description="Manager-Notizen in Vorbereitung." /></ProtectedRoute>} />
        <Route path="/kiosk/devices" element={<ProtectedRoute><KioskDevices /></ProtectedRoute>} />
        <Route path="/kiosk/pairing" element={<ProtectedRoute><KioskPairing /></ProtectedRoute>} />
        <Route path="/todo-templates" element={<ProtectedRoute><TodoTemplates /></ProtectedRoute>} />
        <Route path="/todo-assignments" element={<ProtectedRoute><TodoAssignments /></ProtectedRoute>} />
        <Route path="/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
        <Route path="/settings/*" element={<ProtectedRoute><ComingSoon title="Settings" description="Einstellungen in Vorbereitung. Standort und Mitarbeiter verwalten Sie unter Locations und Employees." /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )

  if (isPublic) {
    return <div className="min-h-screen bg-paper">{routes}<CookieNotice /></div>
  }

  return (
    <div className="flex min-h-screen bg-paper">
      <Sidebar />
      <main className="ml-64 flex-1 p-8"><ReadOnlyNotice />{routes}</main>
      <CookieNotice />
    </div>
  )
}

export default App