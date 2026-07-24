import { NavLink, Outlet } from 'react-router-dom'

const settingsSections = [
  {
    title: 'Location',
    basePath: '/settings/location',
    items: [
      { path: '/settings/location/basic-info', label: 'Basic info' },
      { path: '/settings/location/pos-connection', label: 'POS connection' },
      { path: '/settings/location/plan-billing', label: 'Plan & billing' },
    ],
  },
  {
    title: 'Scheduling',
    basePath: '/settings/scheduling',
    items: [
      { path: '/settings/scheduling/enforcement', label: 'Schedule enforcement' },
      { path: '/settings/scheduling/alerts', label: 'Alerts & permissions' },
      { path: '/settings/scheduling/events', label: 'Events & trades' },
    ],
  },
  {
    title: 'Time tracking',
    basePath: '/settings/time-tracking',
    items: [
      { path: '/settings/time-tracking/options', label: 'Time clock options' },
      { path: '/settings/time-tracking/overtime', label: 'Overtime' },
      { path: '/settings/time-tracking/breaks', label: 'Breaks & compliance' },
    ],
  },
  {
    title: 'Payroll',
    basePath: '/settings/payroll',
    items: [
      { path: '/settings/payroll/settings', label: 'Payroll settings' },
    ],
  },
  {
    title: 'Tips',
    basePath: '/settings/tips',
    items: [
      { path: '/settings/tips/settings', label: 'Tip settings' },
    ],
  },
]

export default function SettingsLayout() {
  return (
    <div className="flex gap-6 h-full">
      <nav className="w-56 shrink-0">
        <h2 className="text-lg font-bold text-gray-800 mb-4">Settings</h2>
        <ul className="space-y-4">
          {settingsSections.map((section) => (
            <li key={section.title}>
              <span className="block text-xs font-semibold uppercase text-gray-400 tracking-wider mb-1">
                {section.title}
              </span>
              <ul className="space-y-0.5">
                {section.items.map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      className={({ isActive }) =>
                        `block px-3 py-1.5 rounded text-sm transition-colors ${
                          isActive
                            ? 'bg-green-50 text-green-600 font-medium'
                            : 'text-gray-600 hover:bg-gray-100'
                        }`
                      }
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex-1 min-w-0">
        <Outlet />
      </div>
    </div>
  )
}
