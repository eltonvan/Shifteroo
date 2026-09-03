import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Register from './pages/Register'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Timesheets = lazy(() => import('./pages/Timesheets'))
const TaskManager = lazy(() => import('./pages/TaskManager'))
const KioskDevices = lazy(() => import('./pages/KioskDevices'))
const KioskPairing = lazy(() => import('./pages/KioskPairing'))
const TodoTemplates = lazy(() => import('./pages/TodoTemplates'))
const TodoAssignments = lazy(() => import('./pages/TodoAssignments'))
const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage'))
const HRDocuments = lazy(() => import('./pages/HRDocuments'))
const HROnboarding = lazy(() => import('./pages/HROnboarding'))
const HRRetirement = lazy(() => import('./pages/HRRetirement'))
const HRHealthInsurance = lazy(() => import('./pages/HRHealthInsurance'))
const SettingsLayout = lazy(() => import('./pages/Settings/SettingsLayout'))
const SettingsForm = lazy(() => import('./pages/Settings/SettingsForm'))

function PageFallback() {
  return <p className="text-gray-500">Laden...</p>
}

function App() {
  const location = useLocation()
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register'

  const routes = (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/my-week" element={<ProtectedRoute><PlaceholderPage title="My Week" description="Ihre persönliche Wochenübersicht mit Arbeitszeiten und Schichten." /></ProtectedRoute>} />
        <Route path="/roster" element={<ProtectedRoute><PlaceholderPage title="Roster List" description="Mitarbeiterliste mit allen Teammitgliedern im Überblick." /></ProtectedRoute>} />
        <Route path="/employees" element={<ProtectedRoute><PlaceholderPage title="Employee Profiles" description="Mitarbeiterprofile mit Verträgen und Qualifikationen." /></ProtectedRoute>} />
        <Route path="/wages" element={<ProtectedRoute><PlaceholderPage title="Wages" description="Lohn- und Gehaltsübersicht aller Mitarbeiter." /></ProtectedRoute>} />
        <Route path="/contracts" element={<ProtectedRoute><PlaceholderPage title="Contract Types" description="Verwaltung von Vertragstypen (Minijob, Vollzeit, Teilzeit)." /></ProtectedRoute>} />
        <Route path="/schedule" element={<ProtectedRoute><PlaceholderPage title="Schedule" description="Wöchentliche Schichtplan-Matrix." /></ProtectedRoute>} />
        <Route path="/time-off" element={<ProtectedRoute><PlaceholderPage title="Time Off" description="Urlaubsanträge und Abwesenheitsverwaltung." /></ProtectedRoute>} />
        <Route path="/my-availability" element={<ProtectedRoute><PlaceholderPage title="My Availability" description="Ihre bevorzugten Arbeitszeiten." /></ProtectedRoute>} />
        <Route path="/team-availability" element={<ProtectedRoute><PlaceholderPage title="Team Availability" description="Team-Verfügbarkeit aus Managementsicht." /></ProtectedRoute>} />
        <Route path="/timesheets" element={<ProtectedRoute><Timesheets /></ProtectedRoute>} />
        <Route path="/hire" element={<ProtectedRoute><PlaceholderPage title="Hire" description="Stellenausschreibungen und Bewerberverfolgung." /></ProtectedRoute>} />
        <Route path="/documents" element={<ProtectedRoute><HRDocuments /></ProtectedRoute>} />
        <Route path="/onboarding" element={<ProtectedRoute><HROnboarding /></ProtectedRoute>} />
        <Route path="/retirement" element={<ProtectedRoute><HRRetirement /></ProtectedRoute>} />
        <Route path="/health-insurance" element={<ProtectedRoute><HRHealthInsurance /></ProtectedRoute>} />
        <Route path="/task-manager" element={<ProtectedRoute><TaskManager /></ProtectedRoute>} />
        <Route path="/manager-log" element={<ProtectedRoute><PlaceholderPage title="Manager Log" description="Tägliche Manager-Notizen mit Wetter- und Umsatzprotokollen." /></ProtectedRoute>} />
        <Route path="/reports" element={<ProtectedRoute><PlaceholderPage title="Reports" description="Arbeitskostenberichte und Anwesenheitskennzahlen." /></ProtectedRoute>} />
        <Route path="/kiosk/devices" element={<ProtectedRoute><KioskDevices /></ProtectedRoute>} />
        <Route path="/kiosk/pairing" element={<ProtectedRoute><KioskPairing /></ProtectedRoute>} />
        <Route path="/todo-templates" element={<ProtectedRoute><TodoTemplates /></ProtectedRoute>} />
        <Route path="/todo-assignments" element={<ProtectedRoute><TodoAssignments /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><SettingsLayout /></ProtectedRoute>}>
          <Route path="*" element={<SettingsForm />} />
          <Route index element={<Navigate to="location/basic-info" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  )

  if (isAuthPage) {
    return <div className="min-h-screen" style={{ backgroundColor: '#F9F9F7' }}>{routes}</div>
  }

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: '#F9F9F7' }}>
      <Sidebar />
      <main className="ml-64 flex-1 p-8">{routes}</main>
    </div>
  )
}

export default App
