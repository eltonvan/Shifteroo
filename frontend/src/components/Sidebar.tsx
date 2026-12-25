import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { canSeeInMenu } from '../services/access'

interface Entry { path: string; title: string }

const GROUPS: { title: string; icon: string; items: Entry[] }[] = [
  { title: 'Start', icon: '🏠', items: [
    { path: '/dashboard', title: 'Übersicht' },
    { path: '/my-week', title: 'Meine App' },
  ] },
  { title: 'Planung & Zeiten', icon: '📅', items: [
    { path: '/schedules', title: 'Dienstplan' },
    { path: '/timesheets', title: 'Stundenzettel' },
    { path: '/reports', title: 'Berichte' },
  ] },
  { title: 'Betrieb', icon: '👥', items: [
    { path: '/employees', title: 'Mitarbeiter' },
    { path: '/locations', title: 'Standorte' },
  ] },
  { title: 'Aufgaben', icon: '✅', items: [
    { path: '/task-manager', title: 'Aufgaben' },
    { path: '/todo-templates', title: 'Checklisten' },
    { path: '/todo-assignments', title: 'Checklisten zuweisen' },
  ] },
  { title: 'Stempeluhr', icon: '📱', items: [
    { path: '/kiosk/devices', title: 'Geräte' },
    { path: '/kiosk/pairing', title: 'Kopplungscodes' },
  ] },
  { title: 'Konto', icon: '⚙️', items: [
    { path: '/billing', title: 'Abo & Rechnung' },
    { path: '/profile', title: 'Profil' },
  ] },
]

export default function Sidebar() {
  const [open, setOpen] = useState(false) // phones only; from tablet width on it is always there
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const role = user?.membership?.role
  const groups = GROUPS
    .map((g) => ({ ...g, items: g.items.filter((i) => i.path === '/profile' || canSeeInMenu(role, i.path)) }))
    .filter((g) => g.items.length > 0)

  useEffect(() => setOpen(false), [pathname])

  return (
    <>
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between border-b border-hairline bg-wash px-4 py-2">
        <img src="/logo-horizontal.png" alt="Shifteroo" className="h-7 w-auto" />
        <button type="button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}
          className="rounded-lg border border-hairline bg-white px-3 py-2 text-sm font-medium text-ink">
          {open ? 'Schließen' : 'Menü'}
        </button>
      </header>
      {open && <div className="md:hidden fixed inset-0 z-30 bg-black/40" onClick={() => setOpen(false)} />}

      <div id="menu" className={`${open ? 'flex' : 'hidden'} md:flex fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-hairline bg-wash`}>
        <div className="border-b border-hairline p-4">
          <img src="/logo-horizontal.png" alt="Shifteroo" className="h-8 w-auto" />
        </div>

        <nav aria-label="Hauptmenü" className="flex-1 space-y-4 overflow-y-auto p-3">
          {groups.map((group) => (
            <div key={group.title}>
              <p className="flex items-center gap-2 px-3 pb-1 text-xs font-semibold text-muted">
                <span aria-hidden>{group.icon}</span>{group.title}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.path}>
                    <Link to={item.path} aria-current={pathname === item.path ? 'page' : undefined}
                      className={`block rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                        pathname === item.path ? 'bg-white text-accent shadow-sm' : 'text-body hover:bg-white/60'
                      }`}>
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t border-hairline p-4 text-xs">
          {user ? (
            <>
              <p className="font-medium text-body">{`${user.first_name} ${user.last_name}`.trim() || user.username}</p>
              <button onClick={() => { logout(); navigate('/login') }} className="text-red-600 transition-colors hover:text-red-800">
                Abmelden
              </button>
            </>
          ) : (
            <Link to="/login" className="text-accent hover:underline">Anmelden</Link>
          )}
        </div>
      </div>
    </>
  )
}
