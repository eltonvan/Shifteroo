import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'

type Field = {
  key: string
  label: string
  type?: 'text' | 'select' | 'checkbox'
  options?: { value: string; label: string }[]
}

type PageConfig = {
  title: string
  fields: Field[]
  defaults: Record<string, string | boolean>
  note?: string
}

const PAGES: Record<string, PageConfig> = {
  '/settings/location/basic-info': {
    title: 'Basic Info',
    defaults: { name: 'Main Restaurant', address: 'Musterstraße 123, 10115 Berlin', phone: '+49 30 1234567', timezone: 'Europe/Berlin' },
    note: 'Geofence radius: 100m • Coordinates: 52.5200,13.4050',
    fields: [
      { key: 'name', label: 'Location Name' },
      { key: 'address', label: 'Address' },
      { key: 'phone', label: 'Phone' },
      { key: 'timezone', label: 'Timezone', type: 'select', options: [
        { value: 'Europe/Berlin', label: 'Central European Time (CET)' },
        { value: 'Europe/Vienna', label: 'Central European Time (Vienna)' },
        { value: 'Europe/Zurich', label: 'Central European Time (Zurich)' },
      ]},
    ],
  },
  '/settings/location/pos-connection': {
    title: 'POS Connection',
    defaults: { provider: 'none', apiKey: '' },
    fields: [
      { key: 'provider', label: 'Provider', type: 'select', options: [
        { value: 'none', label: 'None' },
        { value: 'square', label: 'Square' },
        { value: 'toast', label: 'Toast' },
      ]},
      { key: 'apiKey', label: 'API Key' },
    ],
  },
  '/settings/location/plan-billing': {
    title: 'Plan & Billing',
    defaults: { plan: 'starter' },
    fields: [
      { key: 'plan', label: 'Plan', type: 'select', options: [
        { value: 'free', label: 'Free' },
        { value: 'starter', label: 'Starter' },
        { value: 'premium', label: 'Premium' },
      ]},
    ],
  },
  '/settings/scheduling/enforcement': {
    title: 'Schedule Enforcement',
    defaults: { requireSchedule: true },
    fields: [{ key: 'requireSchedule', label: 'Require published schedule', type: 'checkbox' }],
  },
  '/settings/scheduling/alerts': {
    title: 'Alerts & Permissions',
    defaults: { overtimeAlert: true },
    fields: [{ key: 'overtimeAlert', label: 'Alert on overtime risk', type: 'checkbox' }],
  },
  '/settings/scheduling/events': {
    title: 'Events & Trades',
    defaults: { allowTrades: true },
    fields: [{ key: 'allowTrades', label: 'Allow shift trades', type: 'checkbox' }],
  },
  '/settings/time-tracking/options': {
    title: 'Time Clock Options',
    defaults: { pinRequired: true },
    fields: [{ key: 'pinRequired', label: 'Require PIN at kiosk', type: 'checkbox' }],
  },
  '/settings/time-tracking/overtime': {
    title: 'Overtime',
    defaults: { weeklyLimit: '40' },
    fields: [{ key: 'weeklyLimit', label: 'Weekly hours limit' }],
  },
  '/settings/time-tracking/breaks': {
    title: 'Breaks & Compliance',
    defaults: { autoBreaks: true },
    fields: [{ key: 'autoBreaks', label: 'Apply ArbZG break rules', type: 'checkbox' }],
  },
  '/settings/payroll/settings': {
    title: 'Payroll Settings',
    defaults: { cycle: 'monthly' },
    fields: [{ key: 'cycle', label: 'Pay cycle', type: 'select', options: [
      { value: 'weekly', label: 'Weekly' },
      { value: 'monthly', label: 'Monthly' },
    ]}],
  },
  '/settings/tips/settings': {
    title: 'Tip Settings',
    defaults: { pooling: false },
    fields: [{ key: 'pooling', label: 'Enable tip pooling', type: 'checkbox' }],
  },
}

export default function SettingsForm() {
  const { pathname } = useLocation()
  const page = PAGES[pathname]
  const [form, setForm] = useState<Record<string, string | boolean>>({})
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const values = useMemo(() => ({ ...(page?.defaults ?? {}), ...form }), [page, form])

  if (!page) {
    return <p className="text-gray-500">Unbekannte Einstellung.</p>
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    await new Promise((r) => setTimeout(r, 400))
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">{page.title}</h1>
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl space-y-5">
        {page.fields.map((field) => (
          <div key={field.key}>
            {field.type === 'checkbox' ? (
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={Boolean(values[field.key])}
                  onChange={(e) => setForm({ ...values, [field.key]: e.target.checked })}
                />
                {field.label}
              </label>
            ) : field.type === 'select' ? (
              <>
                <label className="block text-sm font-medium text-gray-700 mb-1">{field.label}</label>
                <select
                  value={String(values[field.key] ?? '')}
                  onChange={(e) => setForm({ ...values, [field.key]: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-lilac-500 focus:outline-none"
                >
                  {field.options?.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <label className="block text-sm font-medium text-gray-700 mb-1">{field.label}</label>
                <input
                  type="text"
                  value={String(values[field.key] ?? '')}
                  onChange={(e) => setForm({ ...values, [field.key]: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 focus:ring-2 focus:ring-lilac-500 focus:outline-none"
                />
              </>
            )}
          </div>
        ))}
        <div className="flex items-center justify-between">
          <p className="text-xs text-gray-400">{page.note ?? 'Changes are stored locally until the API is connected.'}</p>
          <button type="submit" disabled={saving}
            className="px-6 py-2 bg-lilac-800 text-white rounded-lg hover:bg-lilac-900 disabled:opacity-50 transition-colors">
            {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  )
}
