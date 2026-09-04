import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api, { unwrapResults } from '../services/api'

interface Employee {
  id: number
  user: { id: number; first_name: string; last_name: string }
  contract_type: string
  max_hours_per_week: number
  role: string
}

interface Shift {
  id: number
  employee: number
  employee_name: string
  location: number
  location_name: string
  start_time: string
  end_time: string
  break_minutes: number
  status: string
}

const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

function formatDate(offset: number, monday: Date): string {
  const d = new Date(monday)
  d.setDate(monday.getDate() + offset)
  return d.toISOString().slice(0, 10)
}

function formatDayHead(monday: Date, offset: number): string {
  const d = new Date(monday)
  d.setDate(monday.getDate() + offset)
  return `${d.getDate()}.${d.getMonth() + 1}.`
}

function todayWeekRange(): { monday: Date; label: string } {
  const today = new Date()
  const day = today.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const monday = new Date(today)
  monday.setDate(today.getDate() + diff)
  monday.setHours(0, 0, 0, 0)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  const weekNum = Math.ceil((monday.getDate() - 1 - (new Date(monday.getFullYear(), 0, 1).getDay() || 7) + 1) / 7)
  return { monday, label: `KW ${weekNum} • ${monday.getDate()}.${monday.getMonth() + 1}. - ${sunday.getDate()}.${sunday.getMonth() + 1}.${sunday.getFullYear()}` }
}

export default function Schedule() {
  const queryClient = useQueryClient()
  const [view, setView] = useState<'week'>('week')
  const [{ monday, label }, setWeekRange] = useState(todayWeekRange)
  const [showModal, setShowModal] = useState<{ day: string; employeeId: number } | null>(null)
  const [shiftForm, setShiftForm] = useState({ start: '08:00', end: '16:00', break_minutes: 30, notes: '' })

  const { data: employees = [] } = useQuery({
    queryKey: ['employees'],
    queryFn: async () => unwrapResults<Employee>((await api.get('/employees/')).data),
  })

  const { data: shifts = [] } = useQuery({
    queryKey: ['shifts', formatDate(0, monday), formatDate(6, monday)],
    queryFn: async () => unwrapResults<Shift>((await api.get(`/shifts/?start_time__gte=${formatDate(0, monday)}T00:00:00&start_time__lt=${formatDate(7, monday)}T00:00:00`)).data),
  })

  const createMut = useMutation({
    mutationFn: async (data: any) => (await api.post('/shifts/', data)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shifts'] }),
  })
  const deleteMut = useMutation({
    mutationFn: (id: number) => api.delete(`/shifts/${id}/`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shifts'] }),
  })

  const shiftMap = useMemo(() => {
    const map: Record<string, Shift[]> = {}
    for (const s of shifts) {
      const key = `${s.employee}_${s.start_time.slice(0, 10)}`
      if (!map[key]) map[key] = []
      map[key].push(s)
    }
    return map
  }, [shifts])

  const scheduledHours = useMemo(() => {
    const map: Record<number, number> = {}
    for (const s of shifts) {
      const hours = (new Date(s.end_time).getTime() - new Date(s.start_time).getTime()) / 3600000 - s.break_minutes / 60
      map[s.employee] = (map[s.employee] || 0) + hours
    }
    return map
  }, [shifts])

  function prevWeek() { const d = new Date(monday); d.setDate(monday.getDate() - 7); setWeekRange({ monday: d, label: '' }) }
  function nextWeek() { const d = new Date(monday); d.setDate(monday.getDate() + 7); setWeekRange({ monday: d, label: '' }) }
  function goToday() { setWeekRange(todayWeekRange()) }

  const initial = (name: string) => name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?'

  async function handleAddShift() {
    if (!showModal) return
    const start = `${showModal.day}T${shiftForm.start}:00`
    const end = `${showModal.day}T${shiftForm.end}:00`
    await createMut.mutateAsync({
      employee: showModal.employeeId,
      location: 1,
      start_time: start,
      end_time: end,
      break_minutes: shiftForm.break_minutes,
    })
    setShowModal(null)
    setShiftForm({ start: '08:00', end: '16:00', break_minutes: 30, notes: '' })
  }

  function getShiftColor(idx: number) {
    const colors = ['bg-blue-100 text-blue-800 border-blue-200', 'bg-purple-100 text-purple-800 border-purple-200', 'bg-amber-100 text-amber-800 border-amber-200', 'bg-pink-100 text-pink-800 border-pink-200']
    return colors[idx % colors.length]
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Dienstplan</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => setView('week')} className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${view === 'week' ? 'bg-lilac-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>Woche</button>
          <button onClick={() => setView('week')} className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 text-gray-400 cursor-not-allowed">Tag</button>
          <button onClick={() => setView('week')} className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 text-gray-400 cursor-not-allowed">Monat</button>
        </div>
      </div>

      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <button onClick={prevWeek} className="px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50">&lt;</button>
          <button onClick={goToday} className="px-3 py-1.5 bg-lilac-800 text-white rounded-lg text-sm font-medium">Heute</button>
          <button onClick={nextWeek} className="px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50">&gt;</button>
          <span className="text-sm text-gray-600 ml-2">{label}</span>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow overflow-hidden border border-gray-200">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50">
                <th className="text-left px-4 py-3 font-medium text-gray-500 w-56 sticky left-0 bg-gray-50 z-10">Mitarbeiter</th>
                {DAYS.map((day, i) => (
                  <th key={day} className="px-2 py-3 font-medium text-gray-500 text-center min-w-[120px]">
                    <div>{day}</div>
                    <div className="text-xs text-gray-400">{formatDayHead(monday, i)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {employees.map((emp) => {
                const hrs = scheduledHours[emp.id] || 0
                const maxH = emp.max_hours_per_week || 40
                const name = `${emp.user.first_name} ${emp.user.last_name}`.trim() || emp.user.last_name
                return (
                  <tr key={emp.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 sticky left-0 bg-white z-10">
                      <div className="flex items-center gap-2">
                        <div className="bg-lilac-100 rounded-full w-7 h-7 flex items-center justify-center text-xs font-bold text-lilac-800">{initial(name)}</div>
                        <div>
                          <div className="font-medium text-gray-800 text-xs">{name}</div>
                          <div className="text-xs text-gray-400">{emp.role} • {emp.contract_type === 'MINIJOB' ? 'Minijob' : emp.contract_type === 'PART_TIME' ? 'Teilzeit' : 'Vollzeit'}</div>
                          <div className={`text-xs ${hrs > maxH ? 'text-red-600 font-bold' : 'text-gray-400'}`}>
                            {hrs.toFixed(1)}h / {maxH}h
                          </div>
                        </div>
                      </div>
                    </td>
                    {DAYS.map((_, di) => {
                      const dayStr = formatDate(di, monday)
                      const key = `${emp.id}_${dayStr}`
                      const dayShifts = shiftMap[key] || []
                      return (
                        <td key={di} className="px-1 py-2 align-top min-h-[60px]">
                          <div className="flex flex-col gap-0.5 min-h-[48px]">
                            {dayShifts.map((s, si) => (
                              <div key={s.id} className={`px-1.5 py-0.5 rounded text-xs font-medium border cursor-pointer relative group ${getShiftColor(si)}`}>
                                <div className="truncate">{s.start_time.slice(11, 16)}-{s.end_time.slice(11, 16)}</div>
                                <button
                                  onClick={() => deleteMut.mutate(s.id)}
                                  className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white rounded-full text-xs hidden group-hover:flex items-center justify-center"
                                >×</button>
                              </div>
                            ))}
                            <button
                              onClick={() => setShowModal({ day: dayStr, employeeId: emp.id })}
                              className="w-full py-1 text-xs text-gray-300 hover:text-lilac-800 hover:bg-lilac-50 rounded transition-colors"
                            >+</button>
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Shift Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowModal(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg mb-4">Schicht hinzufügen</h3>
            <div className="space-y-3">
              <p className="text-sm text-gray-500">{showModal.day}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Start</label>
                  <input type="time" value={shiftForm.start} onChange={(e) => setShiftForm({...shiftForm, start: e.target.value})}
                    className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Ende</label>
                  <input type="time" value={shiftForm.end} onChange={(e) => setShiftForm({...shiftForm, end: e.target.value})}
                    className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Pause (Minuten)</label>
                <input type="number" value={shiftForm.break_minutes} onChange={(e) => setShiftForm({...shiftForm, break_minutes: +e.target.value})}
                  className="w-full border rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowModal(null)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Abbrechen</button>
                <button onClick={handleAddShift} className="px-4 py-2 text-sm bg-lilac-800 text-white rounded-lg hover:bg-lilac-900">Speichern</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}