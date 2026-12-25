import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactElement } from 'react'
import Employees from '../pages/Employees'
import Reports from '../pages/Reports'
import TaskManager from '../pages/TaskManager'
import api from '../services/api'

const { auth } = vi.hoisted(() => ({ auth: { role: 'OWNER' } }))
vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, membership: { role: auth.role } } }),
}))

const person = (id: number, name: string, extra = {}) => ({
  id, user: { id, first_name: name, last_name: '', email: `${name}@example.com`, username: name },
  location: 1, location_name: 'Mitte', role: 'EMPLOYEE', contract_type: 'PART_TIME', max_hours_per_week: 30,
  hourly_wage: '15.00', must_change_password: false, is_active: true, ...extra,
})
const DATA: Record<string, unknown> = {
  '/employees/': [person(1, 'Olga', { role: 'OWNER' }), person(2, 'Ada'), person(3, 'Gone', { is_active: false })],
  '/locations/': [{ id: 1, name: 'Mitte', address: 'x' }, { id: 2, name: 'Nord', address: 'y' }],
  '/tasks/': [{ id: 5, title: 'Putzen', description: '', assigned_to: null, frequency: 'DAILY', status: 'PENDING' }],
}

const show = (page: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{page}</MemoryRouter></QueryClientProvider>)

let get: any
beforeEach(() => {
  vi.restoreAllMocks()
  auth.role = 'OWNER'
  get = vi.spyOn(api, 'get').mockImplementation(async (url: string) => ({ data: DATA[url] ?? { totals: {}, violations: [] } }))
})

describe('Employees', () => {
  it('invites into the chosen location with the chosen role', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { one_time_password: 'otp' } })
    show(<Employees />)
    await screen.findByText('Ada')
    fireEvent.click(screen.getByRole('button', { name: /einladen/ }))
    fireEvent.change(await screen.findByLabelText('Standort'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('Rolle'), { target: { value: 'SUPERVISOR' } })
    fireEvent.click(screen.getByRole('button', { name: 'Einladen' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/employees/invite/', expect.objectContaining({ location: 2, role: 'SUPERVISOR' })))
  })

  it('moves someone to another location, and never sends an own role change', async () => {
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: {} })
    show(<Employees />)
    await screen.findByText('Ada')
    fireEvent.click(screen.getAllByRole('button', { name: 'Bearbeiten' })[1])
    fireEvent.change(await screen.findByLabelText('Standort'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/employees/2/', expect.objectContaining({ location: 2, role: 'EMPLOYEE' })))

    await waitFor(() => expect(screen.queryByLabelText('Rolle')).toBeNull())
    fireEvent.click(screen.getAllByRole('button', { name: 'Bearbeiten' })[0])
    expect(await screen.findByLabelText('Rolle')).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await waitFor(() => expect(patch).toHaveBeenLastCalledWith('/employees/1/', expect.not.objectContaining({ role: expect.anything() })))
  })
})

describe('TaskManager', () => {
  it('asks the server for the chosen status', async () => {
    show(<TaskManager />)
    await screen.findByText('Putzen')
    fireEvent.click(screen.getByRole('button', { name: 'Erledigt', pressed: false }))
    await waitFor(() => expect(get).toHaveBeenCalledWith('/tasks/', { params: { page_size: 200, status: 'COMPLETED' } }))
  })

  it('offers only active people and asks before deleting', async () => {
    const remove = vi.spyOn(api, 'delete').mockResolvedValue({ data: {} })
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    show(<TaskManager />)
    fireEvent.click(await screen.findByRole('button', { name: 'Löschen' }))
    expect(remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '+ Aufgabe' }))
    expect(await screen.findByRole('option', { name: 'Ada' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Gone' })).toBeNull()
  })

  it('shows staff no controls they may not use', async () => {
    auth.role = 'EMPLOYEE'
    show(<TaskManager />)
    await screen.findByText('Putzen')
    expect(screen.queryByRole('button', { name: 'Löschen' })).toBeNull()
    expect(screen.queryByRole('button', { name: '+ Aufgabe' })).toBeNull()
  })
})

describe('Reports', () => {
  it('asks for dates instead of silently showing this month', async () => {
    show(<Reports />)
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: 'Benutzerdefiniert' }))
    expect(screen.getByRole('status')).toHaveTextContent('Bitte Start- und Enddatum wählen')
    expect(get).toHaveBeenCalledTimes(1)
  })
})
