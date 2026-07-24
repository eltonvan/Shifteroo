import { useState } from 'react'

export default function LocationPosConnection() {
  const [form, setForm] = useState({
    provider: 'none',
    apiKey: '',
    posId: '',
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
      <h1 className="text-2xl font-bold mb-6">POS Connection</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">POS Provider</label>
          <select value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}
            className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none">
            <option value="none">None — manual entry</option>
            <option value="lightspeed">Lightspeed</option>
            <option value="sumup">SumUp</option>
            <option value="square">Square</option>
            <option value="orderbird">Orderbird</option>
          </select>
        </div>
        {form.provider !== 'none' && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">API Key</label>
              <input type="password" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">POS Terminal ID</label>
              <input type="text" value={form.posId} onChange={(e) => setForm({ ...form, posId: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-green-600 focus:outline-none" />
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
