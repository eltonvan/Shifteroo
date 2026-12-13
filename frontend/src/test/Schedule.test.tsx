import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Schedule from '../pages/Schedule'
import api from '../services/api'
import { addDays, dayKey, span, startOfWeek } from '../utils/dates'

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { membership: { role: 'OWNER' } } }),
}))

const monday = startOfWeek(new Date())
const { start, end } = span(dayKey(monday), '09:00', '17:00')
const employee = (id: number, name: string, location: number) => ({
  id, location, location_name: `L${location}`, max_hours_per_week: 40, hourly_wage: '15.00', is_active: true,
  user: { first_name: name, last_name: '', username: name },
})

function dataTransfer() {
  const data: Record<string, string> = {}
  return { setData: (k: string, v: string) => { data[k] = v }, getData: (k: string) => data[k] }
}

describe('Schedule', () => {
  beforeEach(() => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => ({
      data: url === '/employees/'
        ? [employee(1, 'Ada', 1), employee(2, 'Ben', 2)]
        : [{ id: 7, employee: 1, location: 1, start_time: start.toISOString(), end_time: end.toISOString(), break_minutes: 30, status: 'DRAFT' }],
    }))
  })

  const renderPage = () =>
    render(<QueryClientProvider client={new QueryClient()}><Schedule /></QueryClientProvider>)

  it('shows a shift in the column of its local day', async () => {
    renderPage()
    const cell = await screen.findByTestId(`cell-1_${dayKey(monday)}`)
    await waitFor(() => expect(cell.textContent).toContain('09:00–17:00'))
  })

  it('moves a dragged shift to another person and day, keeping its times', async () => {
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: {} })
    renderPage()
    const block = await screen.findByText('09:00–17:00')
    const transfer = dataTransfer()
    fireEvent.dragStart(block, { dataTransfer: transfer })
    fireEvent.drop(screen.getByTestId(`cell-2_${dayKey(addDays(monday, 2))}`), { dataTransfer: transfer })

    const moved = span(dayKey(addDays(monday, 2)), '09:00', '17:00')
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/shifts/7/', {
      employee: 2, location: 2, start_time: moved.start.toISOString(), end_time: moved.end.toISOString(),
    }))
  })

  it('asks before a moved published shift reaches the team', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => ({
      data: url === '/employees/'
        ? [employee(1, 'Ada', 1), employee(2, 'Ben', 2)]
        : [{ id: 7, employee: 1, location: 1, start_time: start.toISOString(), end_time: end.toISOString(), break_minutes: 30, status: 'PUBLISHED' }],
    }))
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: {} })
    patch.mockClear()
    renderPage()
    const transfer = dataTransfer()
    fireEvent.dragStart(await screen.findByText('09:00–17:00'), { dataTransfer: transfer })
    fireEvent.drop(screen.getByTestId(`cell-2_${dayKey(addDays(monday, 2))}`), { dataTransfer: transfer })

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(patch).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Als Entwurf/ }))
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/shifts/7/', expect.objectContaining({ employee: 2, status: 'DRAFT' })))
  })
})
