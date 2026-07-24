import { useState } from 'react'

export default function TimeTrackingOptions() {
  const [form, setForm] = useState({
    method: 'pin',
    geofenceEnabled: true,
    geofenceRadius: 100,
    requirePhoto: false,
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
      <h1 className="text-2xl font-bold mb-6">Time Clock Options</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Clock-in method</label>
          <div className="space-y-2">
            {[
              { value: 'pin', label: 'PIN code' },
              { value: 'nfc', label: 'NFC / RFID badge' },
              { value: 'qrcode', label: 'QR code scan' },
              { value: 'web', label: 'Web browser only' },
            ].map((opt) => (
              <label key={opt.value} className="flex items-center gap-2">
                <input type="radio" name="method" value={opt.value} checked={form.method === opt.value}
                  onChange={(e) => setForm({ ...form, method: e.target.value })} />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.geofenceEnabled}
              onChange={(e) => setForm({ ...form, geofenceEnabled: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Enable geofence</span>
              <p className="text-sm text-gray-500">Restrict clock-in/out to location vicinity.</p>
            </div>
          </label>
        </div>
        {form.geofenceEnabled && (
          <div className="ml-8">
            <label className="block text-sm font-medium text-gray-700 mb-1">Geofence radius (meters)</label>
            <input type="number" value={form.geofenceRadius}
              onChange={(e) => setForm({ ...form, geofenceRadius: +e.target.value })}
              className="w-32 border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
          </div>
        )}
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={form.requirePhoto}
              onChange={(e) => setForm({ ...form, requirePhoto: e.target.checked })} className="mt-1" />
            <div>
              <span className="font-medium">Require photo on clock-in</span>
              <p className="text-sm text-gray-500">Employee must take a photo when clocking in (anti-buddy-punching).</p>
            </div>
          </label>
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
