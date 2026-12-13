import { useState, useCallback } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { canSeeInMenu } from '../services/access'

const collapsibleState = () => ({
  home: false,
  team: false,
  shifts: false,
  hr: false,
  operations: false,
  kiosk: false,
  settings: false,
  // nested sub-menus within settings
  settings_location: false,
  settings_scheduling: false,
  settings_timetracking: false,
  settings_payroll: false,
  settings_tips: false,
})

const Sidebar = () => {
  const [collapsed, setCollapsed] = useState(collapsibleState)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const toggle = useCallback((key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key as keyof typeof prev] }))
  }, [])

  const isActive = (path: string) => location.pathname === path
  const isActivePrefix = (prefix: string) => location.pathname.startsWith(prefix)

  const sidebarItems = [
    {
      id: 'home',
      title: 'Home',
      icon: '🏠',
      items: [
        { path: '/dashboard', title: 'Manager View' },
        { path: '/my-week', title: 'Meine App' },
      ],
    },
    {
      id: 'team',
      title: 'Team',
      icon: '👥',
      items: [
        { path: '/employees', title: 'Mitarbeiter' },
        { path: '/locations', title: 'Standorte' },
        { path: '/wages', title: 'Löhne' },
      ],
    },
    {
      id: 'shifts',
      title: 'Shifts',
      icon: '📅',
      items: [
        { path: '/schedules', title: 'Dienstplan' },
        { path: '/time-off', title: 'Time Off' },
        { path: '/my-availability', title: 'My Availability' },
        { path: '/team-availability', title: 'Team Availability' },
      ],
    },
    {
      id: 'timesheets',
      title: 'Timesheets',
      icon: '📝',
      path: '/timesheets',
    },
    {
      id: 'hire',
      title: 'Hire',
      icon: '👨‍💼',
      path: '/hire',
    },
    {
      id: 'hr',
      title: 'HR',
      icon: '📋',
      items: [
        { path: '/documents', title: 'Documents' },
        { path: '/onboarding', title: 'New Hire Onboarding' },
        { path: '/retirement', title: 'Retirement' },
        { path: '/health-insurance', title: 'Health Insurance' },
      ],
    },

    {
      id: 'kiosk',
      title: 'Kiosk',
      icon: '📱',
      items: [
        { path: '/kiosk/devices', title: 'Geräte' },
        { path: '/kiosk/pairing', title: 'Kopplungscodes' },
      ],
    },
    {
      id: 'operations',
      title: 'Operations',
      icon: '⚙️',
      items: [
        { path: '/task-manager', title: 'Task Manager' },
        { path: '/todo-templates', title: 'Checklisten' },
        { path: '/todo-assignments', title: 'Aufgaben zuweisen' },
        { path: '/reports', title: 'Reports' },
      ],
    },
    {
      id: 'settings',
      title: 'Settings',
      icon: '🔧',
      items: [
        {
          title: 'Location',
          subKey: 'settings_location',
          subItems: [
            { path: '/settings/location/basic-info', title: 'Basic info' },
            { path: '/settings/location/pos-connection', title: 'POS connection' },
            { path: '/settings/location/plan-billing', title: 'Plan & billing' },
          ],
        },
        {
          title: 'Scheduling',
          subKey: 'settings_scheduling',
          subItems: [
            { path: '/settings/scheduling/enforcement', title: 'Schedule enforcement' },
            { path: '/settings/scheduling/alerts', title: 'Alerts & permissions' },
            { path: '/settings/scheduling/events', title: 'Events & trades' },
          ],
        },
        {
          title: 'Time tracking',
          subKey: 'settings_timetracking',
          subItems: [
            { path: '/settings/time-tracking/options', title: 'Time clock options' },
            { path: '/settings/time-tracking/overtime', title: 'Overtime' },
            { path: '/settings/time-tracking/breaks', title: 'Breaks & compliance' },
          ],
        },
        {
          title: 'Payroll',
          subKey: 'settings_payroll',
          subItems: [
            { path: '/settings/payroll/settings', title: 'Payroll settings' },
          ],
        },
        {
          title: 'Tips',
          subKey: 'settings_tips',
          subItems: [
            { path: '/settings/tips/settings', title: 'Tip settings' },
          ],
        },
      ],
    },
  ]

  // Sub-entries either have a path or (settings groups) their first sub-item's path.
  const entryPath = (entry: { path?: string; subItems?: { path: string }[] }) => entry.path ?? entry.subItems?.[0]?.path ?? ''
  const role = user?.membership?.role
  const visibleItems = sidebarItems
    .map((item) => ('path' in item ? item : { ...item, items: item.items?.filter((sub) => canSeeInMenu(role, entryPath(sub))) }))
    .filter((item) => ('path' in item ? canSeeInMenu(role, item.path!) : (item.items?.length ?? 0) > 0))

  const renderSubItem = (subItem: { path: string; title: string }) => (
    <Link
      key={subItem.path}
      to={subItem.path}
      className={`block px-3 py-1.5 rounded text-sm transition-colors ${
        isActive(subItem.path)
          ? 'bg-wash text-accent font-medium'
          : 'text-stone-600 hover:bg-stone-100'
      }`}
    >
      {subItem.title}
    </Link>
  )

  return (
    <div className="w-64 bg-wash h-screen flex flex-col fixed z-30 border-r border-hairline">
      <div className="p-4 border-b border-hairline">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="font-serif text-2xl font-medium text-ink tracking-tightest">Shifteroo</span>
            <span className="w-1.5 h-1.5 rounded-full bg-terracotta mt-1" />
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-2">
        <ul className="space-y-1">
          {visibleItems.map((item) => (
            <li key={item.id}>
              {'path' in item ? (
                <Link
                  to={item.path!}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive(item.path!)
                        ? 'bg-white text-accent shadow-sm'
                        : 'text-body hover:bg-white/60'
                    }`}
                >
                  <span className="text-lg">{item.icon}</span>
                  <span>{item.title}</span>
                </Link>
              ) : (
                <div>
                  <button
                    onClick={() => toggle(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActivePrefix('/' + item.id === '/home' ? '/dashboard' : '/' + item.id)
                        ? 'bg-white text-accent shadow-sm'
                        : 'text-body hover:bg-white/60'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-lg">{item.icon}</span>
                      <span>{item.title}</span>
                    </div>
                    <svg
                      className={`w-3.5 h-3.5 transition-transform text-stone-400 ${
                        collapsed[item.id as keyof typeof collapsed] ? '' : 'rotate-90'
                      }`}
                      fill="none" stroke="currentColor" viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>

                  {!collapsed[item.id as keyof typeof collapsed] && (
                    <ul className="ml-6 mt-1 space-y-0.5 border-l-2 border-stone-100 pl-3">
                      {item.items?.map((subItem: any) => {
                        if (subItem.subItems) {
                          const subKey = subItem.subKey as keyof typeof collapsed
                          const isExpanded = !collapsed[subKey]
                          return (
                            <li key={subItem.title}>
                              <button
                                onClick={() => toggle(subKey)}
                                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded text-sm transition-colors ${
                                    isActivePrefix(subItem.subItems[0]?.path || '')
                                      ? 'text-accent font-medium'
                                      : 'text-stone-600 hover:bg-stone-100'
                                  }`}
                              >
                                <span>{subItem.title}</span>
                                <svg
                                  className={`w-3 h-3 transition-transform text-stone-400 ${
                                    isExpanded ? 'rotate-90' : ''
                                  }`}
                                  fill="none" stroke="currentColor" viewBox="0 0 24 24"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                              </button>
                              {isExpanded && (
                                <ul className="ml-3 mt-0.5 space-y-0.5">
                                  {subItem.subItems.map(renderSubItem)}
                                </ul>
                              )}
                            </li>
                          )
                        }
                        return renderSubItem(subItem)
                      })}
                    </ul>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </nav>

      <div className="p-4 border-t border-hairline text-xs text-stone-500">
        {user ? (
          <div className="space-y-2">
            <p className="font-medium text-stone-700">
              {user.first_name || user.last_name
                ? `${user.first_name} ${user.last_name}`.trim()
                : user.username}
            </p>
            <button
              onClick={() => { logout(); navigate('/login') }}
              className="text-red-600 hover:text-red-800 cursor-pointer transition-colors"
            >
              Abmelden
            </button>
          </div>
        ) : (
          <Link to="/login" className="text-accent hover:underline">Anmelden</Link>
        )}
      </div>
    </div>
  )
}

export default Sidebar
