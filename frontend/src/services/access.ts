export type Role = 'OWNER' | 'SUPERVISOR' | 'EMPLOYEE'

// Paths an EMPLOYEE may open. Also the employee sidebar menu.
const EMPLOYEE_PATHS = [
  '/dashboard',
  '/profile',
  '/my-week',
  '/schedules',
  '/timesheets',
  '/time-off',
  '/my-availability',
  '/task-manager',
]

// Paths a SUPERVISOR may not open. Everything else is allowed.
const SUPERVISOR_DENIED_PATHS = ['/wages', '/billing', '/settings', '/documents', '/onboarding', '/retirement', '/health-insurance']

function isUnder(path: string, prefix: string) {
  return path === prefix || path.startsWith(`${prefix}/`)
}

// Entries shown in the employee sidebar. Narrower than the routes employees may open.
const EMPLOYEE_MENU_PATHS = ['/my-week', '/schedules', '/timesheets', '/time-off', '/my-availability', '/task-manager']

// Unknown or missing role (membership not loaded, or null) is treated as EMPLOYEE.
export function canAccessPath(role: Role | undefined, path: string): boolean {
  if (role === 'OWNER') return true
  if (role === 'SUPERVISOR') return !SUPERVISOR_DENIED_PATHS.some((p) => isUnder(path, p))
  return EMPLOYEE_PATHS.some((p) => isUnder(path, p))
}

// Whether a sidebar entry is shown. Owners and supervisors see every page they may open.
export function canSeeInMenu(role: Role | undefined, path: string): boolean {
  if (role === 'OWNER' || role === 'SUPERVISOR') return canAccessPath(role, path)
  return EMPLOYEE_MENU_PATHS.some((p) => isUnder(path, p))
}
