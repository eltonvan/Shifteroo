import { useState } from 'react'

export default function TimeTrackingOvertime() {
  const [form, setForm] = useState({
    dailyLimit: 10,
    weeklyLimit: 48,
    overtimeRate: 1.25,
    notifyOnOvertime: true,
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    await new Promise((r) => setTimeout(r, 600))
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Overtime</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Daily limit (hours)</label>
            <input type="number" step="0.5" value={form.dailyLimit}
              onChange={(e) => setForm({ ...form, dailyLimit: +e.target.value })}
              className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
            <p className="text-xs text-gray-400 mt-1">ArbZG §3: 10h max</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Weekly limit (hours)</label>
            <input type="number" step="0.5" value={form.weeklyLimit}
              onChange={(e) => setForm({ ...form, weeklyLimit: +e.target.value })}
              className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
            <p className="text-xs text-gray-400 mt-1">ArbZG §3: 48h avg</p>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Overtime multiplier</label>
          <input type="number" step="0.05" value={form.overtimeRate}
            onChange={(e) => setForm({ ...form, overtimeRate: +e.target.value })}
            className="w-32 border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
        </div>
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.notifyOnOvertime}
              onChange={(e) => setForm({ ...form, notifyOnOvertime: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Overtime alerts</span>
              <p className="text-sm text-gray-500">Notify manager when employee approaches overtime limit.</p>
            </div>
          </label>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={saving}
            className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-900 disabled:opacity-50 transition-colors">
            {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}
