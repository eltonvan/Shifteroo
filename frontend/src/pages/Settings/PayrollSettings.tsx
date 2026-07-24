import { useState } from 'react'

export default function PayrollSettingsPage() {
  const [form, setForm] = useState({
    frequency: 'monthly',
    payDay: '15',
    lockAfterApproval: true,
    datevExportEnabled: false,
    datevCustomerId: '',
    datevConsultantId: '',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    await new Promise((r) => setTimeout(r, 800))
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Payroll Settings</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Pay frequency</label>
            <select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}
              className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none">
              <option value="monthly">Once a month (German standard)</option>
              <option value="biweekly">Bi-weekly</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Pay day</label>
            <select value={form.payDay} onChange={(e) => setForm({ ...form, payDay: e.target.value })}
              className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none">
              {[...Array(28)].map((_, i) => (
                <option key={i + 1} value={String(i + 1)}>{i + 1}. of the month</option>
              ))}
            </select>
          </div>
        </div>

        <hr className="border-gray-200" />

        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.lockAfterApproval}
              onChange={(e) => setForm({ ...form, lockAfterApproval: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Lock timesheets after approval</span>
              <p className="text-sm text-gray-500">Prevent modifications after a timesheet has been approved (Revisionssicherheit gemäß GoBD).</p>
            </div>
          </label>
        </div>

        <hr className="border-gray-200" />

        <div>
          <h3 className="font-semibold mb-3">DATEV Export (LODAS / Lohn und Gehalt)</h3>
          <div className="space-y-4">
            <div>
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={form.datevExportEnabled}
                  onChange={(e) => setForm({ ...form, datevExportEnabled: e.target.checked })} className="mt-1" />
                <div>
                  <span className="font-medium">Enable DATEV export</span>
                  <p className="text-sm text-gray-500">Generate compliant DATEV CSV files for your tax advisor/Steuerberater.</p>
                </div>
              </label>
            </div>
            {form.datevExportEnabled && (
              <div className="grid grid-cols-2 gap-4 ml-8">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">DATEV customer ID (Beraternummer)</label>
                  <input type="text" value={form.datevCustomerId}
                    onChange={(e) => setForm({ ...form, datevCustomerId: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Consultant ID (Mandantennummer)</label>
                  <input type="text" value={form.datevConsultantId}
                    onChange={(e) => setForm({ ...form, datevConsultantId: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <div className="text-xs text-gray-400">
            <p>Pay period anchor: 1st of the month</p>
            <p>Export format: DATEV LODAS CSV (AW)</p>
          </div>
          <button type="submit" disabled={saving}
            className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-900 disabled:opacity-50 transition-colors">
            {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}
