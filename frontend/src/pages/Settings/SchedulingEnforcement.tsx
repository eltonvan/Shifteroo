import { useState } from 'react'

export default function SchedulingEnforcement() {
  const [form, setForm] = useState({ enforceAdherence: true, allowEarlyClockIn: false, earlyClockInMinutes: 15 })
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
      <h1 className="text-2xl font-bold mb-6">Schedule Enforcement</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-6">
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.enforceAdherence}
              onChange={(e) => setForm({ ...form, enforceAdherence: e.target.checked })}
              className="mt-1" />
            <div>
              <span className="font-medium">Enforce schedule adherence</span>
              <p className="text-sm text-gray-500">Require employees to follow their assigned shifts. Early or late clock-ins outside a grace window will be flagged.</p>
            </div>
          </label>
        </div>
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.allowEarlyClockIn}
              onChange={(e) => setForm({ ...form, allowEarlyClockIn: e.target.checked })}
              className="mt-1" />
            <div>
              <span className="font-medium">Allow early clock-in</span>
              <p className="text-sm text-gray-500">Let employees clock in before their shift starts.</p>
            </div>
          </label>
        </div>
        {form.allowEarlyClockIn && (
          <div className="ml-8">
            <label className="block text-sm font-medium text-gray-700 mb-1">Early clock-in grace period (minutes)</label>
            <input type="number" value={form.earlyClockInMinutes}
              onChange={(e) => setForm({ ...form, earlyClockInMinutes: +e.target.value })}
              className="w-32 border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
          </div>
        )}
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
