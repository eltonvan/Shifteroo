import { useState } from 'react'

export default function TimeTrackingBreaks() {
  const [form, setForm] = useState({
    autoDeductBreak: true,
    breakThreshold: 6,
    longBreakThreshold: 9,
    minBreakMinutes: 30,
    minLongBreakMinutes: 45,
  })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    await new Promise((r) => setTimeout(r, 600))
    setSaving(false)
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Breaks & Compliance</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-6">
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.autoDeductBreak}
              onChange={(e) => setForm({ ...form, autoDeductBreak: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Auto-deduct break time</span>
              <p className="text-sm text-gray-500">Automatically apply required break deductions per Arbeitszeitgesetz (ArbZG) §4.</p>
            </div>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Break threshold (hours)</label>
            <input type="number" step="0.5" value={form.breakThreshold}
              onChange={(e) => setForm({ ...form, breakThreshold: +e.target.value })}
              className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
            <p className="text-xs text-gray-400 mt-1">Shifts ≥ this require {form.minBreakMinutes}min break</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Min break duration (minutes)</label>
            <input type="number" value={form.minBreakMinutes}
              onChange={(e) => setForm({ ...form, minBreakMinutes: +e.target.value })}
              className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Long break threshold (hours)</label>
            <input type="number" step="0.5" value={form.longBreakThreshold}
              onChange={(e) => setForm({ ...form, longBreakThreshold: +e.target.value })}
              className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
            <p className="text-xs text-gray-400 mt-1">Shifts ≥ this require {form.minLongBreakMinutes}min break</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Min long break (minutes)</label>
            <input type="number" value={form.minLongBreakMinutes}
              onChange={(e) => setForm({ ...form, minLongBreakMinutes: +e.target.value })}
              className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={saving}
            className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-900 disabled:opacity-50 transition-colors">
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}
