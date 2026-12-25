// Lists that several pages choose from. One cache entry each, and always every row.
import { useQuery } from '@tanstack/react-query'
import { fetchAll } from './api'

export interface Employee {
  id: number
  user: { id: number; first_name: string; last_name: string; email: string; username: string }
  company: number
  location: number
  location_name: string
  role: 'OWNER' | 'SUPERVISOR' | 'EMPLOYEE'
  contract_type: string
  max_hours_per_week: number
  hourly_wage?: string
  must_change_password: boolean
  is_active: boolean
}

export interface Location {
  id: number
  name: string
  address: string
}

export const personName = (user: { first_name: string; last_name: string; username?: string }) =>
  `${user.first_name} ${user.last_name}`.trim() || user.username || '—'

export const useEmployees = (enabled = true) =>
  useQuery({ queryKey: ['employees', 'all'], queryFn: () => fetchAll<Employee>('/employees/'), enabled })

export const useLocations = () =>
  useQuery({ queryKey: ['locations'], queryFn: () => fetchAll<Location>('/locations/') })
