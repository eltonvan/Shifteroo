import { useState } from 'react'

export default function SchedulingEvents() {
  const [form, setForm] = useState({
    shiftTrades: true,
    managerApprovalRequired: true,
    maxTradesPerMonth: 3,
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
      <h1 className="text-2xl font-bold mb-6">Events & Trades</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-6">
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.shiftTrades}
              onChange={(e) => setForm({ ...form, shiftTrades: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Allow shift trades</span>
              <p className="text-sm text-gray-500">Let employees trade shifts with each other.</p>
            </div>
          </label>
        </div>
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.managerApprovalRequired}
              onChange={(e) => setForm({ ...form, managerApprovalRequired: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Manager approval required</span>
              <p className="text-sm text-gray-500">All shift trades and time-off requests require manager approval.</p>
            </div>
          </label>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Max trades per employee per month</label>
          <input type="number" value={form.maxTradesPerMonth}
            onChange={(e) => setForm({ ...form, maxTradesPerMonth: +e.target.value })}
            className="w-32 border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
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
