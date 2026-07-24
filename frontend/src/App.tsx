import { Routes, Route, Navigate } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Timesheets from './pages/Timesheets'
import TaskManager from './pages/TaskManager'
import KioskDevices from './pages/KioskDevices'
import KioskPairing from './pages/KioskPairing'
import TodoTemplates from './pages/TodoTemplates'
import TodoAssignments from './pages/TodoAssignments'
import PlaceholderPage from './pages/PlaceholderPage'
import HRDocuments from './pages/HRDocuments'
import HROnboarding from './pages/HROnboarding'
import HRRetirement from './pages/HRRetirement'
import HRHealthInsurance from './pages/HRHealthInsurance'
import SettingsLayout from './pages/Settings/SettingsLayout'
import LocationBasicInfo from './pages/Settings/LocationBasicInfo'
import LocationPosConnection from './pages/Settings/LocationPosConnection'
import LocationPlanBilling from './pages/Settings/LocationPlanBilling'
import SchedulingEnforcement from './pages/Settings/SchedulingEnforcement'
import SchedulingAlerts from './pages/Settings/SchedulingAlerts'
import SchedulingEvents from './pages/Settings/SchedulingEvents'
import TimeTrackingOptions from './pages/Settings/TimeTrackingOptions'
import TimeTrackingOvertime from './pages/Settings/TimeTrackingOvertime'
import TimeTrackingBreaks from './pages/Settings/TimeTrackingBreaks'
import PayrollSettingsPage from './pages/Settings/PayrollSettings'
import TipsSettingsPage from './pages/Settings/TipsSettings'

function App() {
  return (
    <div className="flex min-h-screen" style={{ backgroundColor: '#F9F9F7' }}>
      <Sidebar />
      <main className="ml-64 flex-1 p-8">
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
            <Route path="location/basic-info" element={<LocationBasicInfo />} />
            <Route path="location/pos-connection" element={<LocationPosConnection />} />
            <Route path="location/plan-billing" element={<LocationPlanBilling />} />
            <Route path="scheduling/enforcement" element={<SchedulingEnforcement />} />
            <Route path="scheduling/alerts" element={<SchedulingAlerts />} />
            <Route path="scheduling/events" element={<SchedulingEvents />} />
            <Route path="time-tracking/options" element={<TimeTrackingOptions />} />
            <Route path="time-tracking/overtime" element={<TimeTrackingOvertime />} />
            <Route path="time-tracking/breaks" element={<TimeTrackingBreaks />} />
            <Route path="payroll/settings" element={<PayrollSettingsPage />} />
            <Route path="tips/settings" element={<TipsSettingsPage />} />
            <Route index element={<Navigate to="location/basic-info" replace />} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  )
}

export default App
