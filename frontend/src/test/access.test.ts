import { describe, it, expect } from 'vitest'
import { canAccessPath, canSeeInMenu } from '../services/access'

describe('canAccessPath', () => {
  it('owners may open everything', () => {
    expect(canAccessPath('OWNER', '/wages')).toBe(true)
    expect(canAccessPath('OWNER', '/settings/location/basic-info')).toBe(true)
    expect(canAccessPath('OWNER', '/documents')).toBe(true)
  })

  it('supervisors may not open wages, settings or HR', () => {
    expect(canAccessPath('SUPERVISOR', '/wages')).toBe(false)
    expect(canAccessPath('SUPERVISOR', '/settings/payroll/settings')).toBe(false)
    expect(canAccessPath('SUPERVISOR', '/health-insurance')).toBe(false)
    expect(canAccessPath('SUPERVISOR', '/billing')).toBe(false)
    expect(canAccessPath('SUPERVISOR', '/employees')).toBe(true)
    expect(canAccessPath('SUPERVISOR', '/reports')).toBe(true)
  })

  it('employees may only open their own pages', () => {
    expect(canAccessPath('EMPLOYEE', '/schedules')).toBe(true)
    expect(canAccessPath('EMPLOYEE', '/my-week')).toBe(true)
    expect(canAccessPath('EMPLOYEE', '/employees')).toBe(false)
    expect(canAccessPath('EMPLOYEE', '/reports')).toBe(false)
  })

  it('dashboard and profile are open to every role', () => {
    for (const role of ['OWNER', 'SUPERVISOR', 'EMPLOYEE'] as const) {
      expect(canAccessPath(role, '/dashboard')).toBe(true)
      expect(canAccessPath(role, '/profile')).toBe(true)
    }
  })

  it('unknown membership is treated as employee', () => {
    expect(canAccessPath(undefined, '/employees')).toBe(false)
    expect(canAccessPath(undefined, '/schedules')).toBe(true)
  })

  it('employee menu hides the manager dashboard but keeps their own pages', () => {
    expect(canSeeInMenu('EMPLOYEE', '/dashboard')).toBe(false)
    expect(canSeeInMenu('EMPLOYEE', '/my-week')).toBe(true)
    expect(canSeeInMenu(undefined, '/employees')).toBe(false)
    expect(canSeeInMenu('SUPERVISOR', '/dashboard')).toBe(true)
  })
})
