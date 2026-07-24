import { useState } from 'react'

export default function TipsSettingsPage() {
  const [form, setForm] = useState({
    tipPoolEnabled: true,
    allocationMethod: 'hours',
    managerShare: false,
    tipPercentage: 0,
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
      <h1 className="text-2xl font-bold mb-6">Tip Settings</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-6">
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.tipPoolEnabled}
              onChange={(e) => setForm({ ...form, tipPoolEnabled: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Enable tip pool</span>
              <p className="text-sm text-gray-500">Collect and distribute tips among eligible employees.</p>
            </div>
          </label>
        </div>
        {form.tipPoolEnabled && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Allocation method</label>
              <div className="space-y-2">
                {[
                  { value: 'hours', label: 'By hours worked (proportional)' },
                  { value: 'equal', label: 'Equal split' },
                  { value: 'percentage', label: 'By sales percentage' },
                  { value: 'role', label: 'By role/position weight' },
                ].map((opt) => (
                  <label key={opt.value} className="flex items-center gap-2">
                    <input type="radio" name="allocation" value={opt.value}
                      checked={form.allocationMethod === opt.value}
                      onChange={(e) => setForm({ ...form, allocationMethod: e.target.value })} />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="flex items-start gap-3">
                <input type="checkbox" checked={form.managerShare}
                  onChange={(e) => setForm({ ...form, managerShare: e.target.checked })} className="mt-1" />
                <div>
                  <span className="font-medium">Include managers in tip pool</span>
                  <p className="text-sm text-gray-500">Note: German law may restrict manager tip participation (TRMG).</p>
                </div>
              </label>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Auto tip charge (%)</label>
              <div className="flex items-center gap-2">
                <input type="number" step="0.5" value={form.tipPercentage}
                  onChange={(e) => setForm({ ...form, tipPercentage: +e.target.value })}
                  className="w-24 border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
                <span className="text-sm text-gray-500">% added to customer bill</span>
              </div>
            </div>
          </>
        )}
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
