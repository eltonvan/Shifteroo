import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../services/api'
import { useAuth } from '../contexts/AuthContext'

type Period = 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'custom'

interface ViolationTotals {
  total_violations: number
  rest_period_violations: number
  break_deficit_violations: number
  daily_hours_violations: number
}

interface Violation {
  employee_name: string
  date: string
  violation: string
  type: string
}

interface MinijobRow {
  employee_id: number
  employee_name: string
  hourly_wage: string
  hours_this_month: number
  gross_earnings_eur: string
  monthly_limit_eur: string
  progress_percent: number
  warning: boolean
  exceeded: boolean
}

interface ExportEmployee {
  employee_name: string
  hourly_wage: string
  total_hours: number
  total_break_minutes: number
  gross_wages_eur: string
  entries: any[]
}

export default function Reports() {
  const [period, setPeriod] = useState<Period>('this_month')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [tab, setTab] = useState<'compliance' | 'minijob' | 'export'>('compliance')
  const { user } = useAuth()
  // Minijob and export endpoints are owner-only; supervisors see the compliance tab.
  const tabs = user?.membership?.role === 'OWNER'
    ? (['compliance', 'minijob', 'export'] as const)
    : (['compliance'] as const)

  const params = period === 'custom' && startDate && endDate
    ? `start_date=${startDate}&end_date=${endDate}`
    : `period=${period}`

  const { data: compliance, isLoading: loadingC } = useQuery({
    queryKey: ['reports-compliance', params],
    queryFn: async () => {
      const res = await api.get(`/reports/compliance-violations/?${params}`)
      return res.data as { totals: ViolationTotals; violations: Violation[] }
    },
    enabled: tab === 'compliance',
  })

  const { data: minijob, isLoading: loadingM } = useQuery({
    queryKey: ['reports-minijob', params],
    queryFn: async () => {
      const res = await api.get(`/reports/minijob-status/?${params}`)
      return res.data as MinijobRow[]
    },
    enabled: tab === 'minijob',
  })

  const { data: exportData, isLoading: loadingE } = useQuery({
    queryKey: ['reports-export', params],
    queryFn: async () => {
      const res = await api.get(`/reports/timesheet-export/?${params}`)
      return res.data as { employees: ExportEmployee[] }
    },
    enabled: tab === 'export',
  })

  async function handleFullExport() {
    setExporting(true)
    setExportError('')
    try {
      const res = await api.get('/export/full/', { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `shifteroo-export-${new Date().toISOString().slice(0, 10)}.zip`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      setExportError('Der Export ist fehlgeschlagen. Bitte erneut versuchen.')
    } finally {
      setExporting(false)
    }
  }

  function handleCSV() {
    if (!exportData?.employees) return
    const rows = [['Mitarbeiter', 'Stundenlohn', 'Gesamtstunden', 'Pausenminuten', 'Bruttolohn']]
    for (const e of exportData.employees) {
      rows.push([e.employee_name, e.hourly_wage, String(e.total_hours), String(e.total_break_minutes), e.gross_wages_eur])
    }
    const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `stundenexport_${new Date().toISOString().slice(0,10)}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <h1 className="text-2xl font-bold">Reports</h1>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6">
        {(['this_week', 'last_week', 'this_month', 'last_month', 'custom'] as Period[]).map((p) => (
          <button key={p} onClick={() => setPeriod(p)}
            className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${period === p ? 'bg-accent text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'}`}>
            {p === 'this_week' ? 'Diese Woche' : p === 'last_week' ? 'Letzte Woche' : p === 'this_month' ? 'Dieser Monat' : p === 'last_month' ? 'Letzter Monat' : 'Benutzerdefiniert'}
          </button>
        ))}
        {period === 'custom' && (
          <div className="flex items-center gap-2">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm" />
            <span className="text-stone-400">–</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="border rounded-lg px-2 py-1.5 text-sm" />
          </div>
        )}
      </div>

      <div className="flex gap-1 mb-6 border-b">
        {tabs.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-accent text-accent' : 'border-transparent text-stone-500 hover:text-stone-700'}`}>
            {t === 'compliance' ? 'ArbZG-Compliance' : t === 'minijob' ? 'Minijob-Radar' : 'Lohnbuchhaltung & Export'}
          </button>
        ))}
      </div>

      {/* Tab 1: Compliance */}
      {tab === 'compliance' && (
        <div className="space-y-6">
          {loadingC ? <p className="text-stone-400">Lade...</p> : compliance ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <MetricBadge label="Verstöße gesamt" value={compliance.totals.total_violations} color="bg-red-50 text-red-700" />
                <MetricBadge label="Ruhezeit &lt; 11h" value={compliance.totals.rest_period_violations} color="bg-orange-50 text-orange-700" />
                <MetricBadge label="Pausendefizit" value={compliance.totals.break_deficit_violations} color="bg-yellow-50 text-yellow-700" />
                <MetricBadge label="Tageshöchstarbeitszeit" value={compliance.totals.daily_hours_violations} color="bg-purple-50 text-purple-700" />
              </div>

              {compliance.violations.length === 0 ? (
                <div className="bg-white rounded-xl border p-8 text-center text-stone-400">Keine ArbZG-Verstöße im gewählten Zeitraum.</div>
              ) : (
                <div className="bg-white rounded-xl border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-stone-50 text-left text-stone-500">
                        <th className="px-4 py-3 font-medium">Mitarbeiter</th>
                        <th className="px-4 py-3 font-medium">Datum</th>
                        <th className="px-4 py-3 font-medium">Verstoß</th>
                        <th className="px-4 py-3 font-medium">Typ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {compliance.violations.map((v, i) => (
                        <tr key={i} className="hover:bg-stone-50">
                          <td className="px-4 py-3 font-medium text-stone-800">{v.employee_name}</td>
                          <td className="px-4 py-3 text-stone-600">{v.date}</td>
                          <td className="px-4 py-3 text-stone-600">{v.violation}</td>
                          <td className="px-4 py-3">
                            <span className={`text-xs px-2 py-0.5 rounded-full ${v.type === 'rest_period' ? 'bg-orange-100 text-orange-700' : v.type === 'break_deficit' ? 'bg-yellow-100 text-yellow-700' : 'bg-purple-100 text-purple-700'}`}>
                              {v.type === 'rest_period' ? 'Ruhezeit' : v.type === 'break_deficit' ? 'Pause' : 'Tageshöchstdauer'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* Tab 2: Minijob */}
      {tab === 'minijob' && (
        <div>
          {loadingM ? <p className="text-stone-400">Lade...</p> : minijob && minijob.length === 0 ? (
            <div className="bg-white rounded-xl border p-8 text-center text-stone-400">Keine Minijob-Mitarbeiter vorhanden.</div>
          ) : (
            <div className="space-y-4">
              {minijob?.map((m) => (
                <div key={m.employee_id} className="bg-white rounded-xl border p-5">
                  <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                    <div>
                      <h3 className="font-bold text-stone-800">{m.employee_name}</h3>
                      <p className="text-xs text-stone-500">{m.hours_this_month}h × {m.hourly_wage} € = {m.gross_earnings_eur} €</p>
                    </div>
                    <span className={`text-xs px-3 py-1 rounded-full font-medium ${m.exceeded ? 'bg-red-100 text-red-700' : m.warning ? 'bg-yellow-100 text-yellow-700' : 'bg-wash text-accent'}`}>
                      {m.gross_earnings_eur} € / {m.monthly_limit_eur} €
                    </span>
                  </div>
                  <div className="w-full bg-stone-100 rounded-full h-3">
                    <div className={`h-3 rounded-full transition-all ${m.exceeded ? 'bg-red-500' : m.warning ? 'bg-yellow-500' : 'bg-terracotta'}`}
                      style={{ width: `${Math.min(m.progress_percent, 100)}%` }} />
                  </div>
                  <div className="flex justify-between mt-1">
                    <span className="text-xs text-stone-400">{m.progress_percent}% erreicht</span>
                    {m.exceeded && <span className="text-xs text-red-600 font-semibold">Gefahr: Überschreitung!</span>}
                    {m.warning && !m.exceeded && <span className="text-xs text-yellow-600 font-semibold">Grenze bald erreicht</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Export */}
      {tab === 'export' && (
        <div>
          <div className="bg-white rounded-xl border p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-stone-600">
              Alle Daten des Betriebs als ZIP (CSV und JSON): Mitarbeiter, Schichten, Zeiteinträge, Korrekturen und Aufgaben.
            </p>
            <button onClick={handleFullExport} disabled={exporting}
              className="px-4 py-2 border border-accent text-accent rounded-lg text-sm font-medium hover:bg-wash disabled:opacity-50">
              {exporting ? 'Wird erstellt...' : 'Alle Daten herunterladen'}
            </button>
            {exportError && <p role="alert" className="w-full text-sm text-red-600">{exportError}</p>}
          </div>
          {loadingE ? <p className="text-stone-400">Lade...</p> : exportData?.employees && exportData.employees.length === 0 ? (
            <div className="bg-white rounded-xl border p-8 text-center text-stone-400">Keine Daten im gewählten Zeitraum.</div>
          ) : (
            <>
              <div className="flex justify-end mb-4">
                <button onClick={handleCSV} className="px-4 py-2 bg-accent text-white rounded-lg text-sm font-medium hover:bg-ink">
                  CSV-Export
                </button>
              </div>
              <div className="bg-white rounded-xl border overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-stone-50 text-left text-stone-500">
                      <th className="px-4 py-3 font-medium">Mitarbeiter</th>
                      <th className="px-4 py-3 font-medium">Stundenlohn</th>
                      <th className="px-4 py-3 font-medium">Gesamtstunden</th>
                      <th className="px-4 py-3 font-medium">Pausen (min)</th>
                      <th className="px-4 py-3 font-medium">Bruttolohn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {exportData?.employees.map((e, i) => (
                      <tr key={i} className="hover:bg-stone-50">
                        <td className="px-4 py-3 font-medium text-stone-800">{e.employee_name}</td>
                        <td className="px-4 py-3 text-stone-600">{e.hourly_wage} €</td>
                        <td className="px-4 py-3 text-stone-600">{e.total_hours} h</td>
                        <td className="px-4 py-3 text-stone-600">{e.total_break_minutes}</td>
                        <td className="px-4 py-3 font-medium text-accent">{e.gross_wages_eur} €</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function MetricBadge({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className={`rounded-xl p-4 border ${color.replace('text-', 'border-').replace('700', '200')}`}>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
      <p className="text-xs text-stone-500 mt-1">{label}</p>
    </div>
  )
}