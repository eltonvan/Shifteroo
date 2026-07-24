import { useState } from 'react'

export default function SchedulingAlerts() {
  const [form, setForm] = useState({
    scheduleChanges: true,
    shiftReminders: true,
    reminderMinutes: 60,
    openShifts: true,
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
      <h1 className="text-2xl font-bold mb-6">Alerts & Permissions</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-6">
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.scheduleChanges}
              onChange={(e) => setForm({ ...form, scheduleChanges: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Schedule change notifications</span>
              <p className="text-sm text-gray-500">Notify employees when their schedule changes.</p>
            </div>
          </label>
        </div>
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.shiftReminders}
              onChange={(e) => setForm({ ...form, shiftReminders: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Shift reminders</span>
              <p className="text-sm text-gray-500">Send reminders before shifts start.</p>
            </div>
          </label>
        </div>
        {form.shiftReminders && (
          <div className="ml-8">
            <label className="block text-sm font-medium text-gray-700 mb-1">Reminder before shift (minutes)</label>
            <input type="number" value={form.reminderMinutes}
              onChange={(e) => setForm({ ...form, reminderMinutes: +e.target.value })}
              className="w-32 border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
          </div>
        )}
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.openShifts}
              onChange={(e) => setForm({ ...form, openShifts: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Open shift notifications</span>
              <p className="text-sm text-gray-500">Notify eligible employees when open shifts become available.</p>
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
