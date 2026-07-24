import { useState } from 'react'

interface InsuranceRecord {
  id: number
  employee: string
  provider: string
  type: 'gesetzlich' | 'privat'
  membershipId: string
  status: 'active' | 'pending' | 'cancelled'
  monthlyContribution: string
}

const records: InsuranceRecord[] = [
  { id: 1, employee: 'Anna Müller', provider: 'AOK Nordost', type: 'gesetzlich', membershipId: 'AOK-123456-X', status: 'active', monthlyContribution: '€412.50' },
  { id: 2, employee: 'Ben Schmidt', provider: 'Techniker Krankenkasse', type: 'gesetzlich', membershipId: 'TK-789012-Y', status: 'active', monthlyContribution: '€398.20' },
  { id: 3, employee: 'Aisha Khan', provider: 'DKV', type: 'privat', membershipId: 'DKV-345678-Z', status: 'active', monthlyContribution: '€245.00' },
  { id: 4, employee: 'Carl Jung', provider: 'Barmer', type: 'gesetzlich', membershipId: 'BAR-901234-W', status: 'pending', monthlyContribution: '€425.80' },
  { id: 5, employee: 'Dora Weber', provider: 'AOK Nordost', type: 'gesetzlich', membershipId: 'AOK-567890-V', status: 'cancelled', monthlyContribution: '—' },
]

export default function HRHealthInsurance() {
  const [search, setSearch] = useState('')

  const filtered = records.filter(
    (r) =>
      r.employee.toLowerCase().includes(search.toLowerCase()) ||
      r.provider.toLowerCase().includes(search.toLowerCase()),
  )

  const statusBadge = (status: InsuranceRecord['status']) => {
    if (status === 'active') return <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Active</span>
    if (status === 'pending') return <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">Pending</span>
    return <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">Cancelled</span>
  }

  const typeBadge = (type: InsuranceRecord['type']) => {
    if (type === 'gesetzlich') return <span className="text-xs bg-green-100 text-green-600 px-2 py-0.5 rounded-full">Statutory</span>
    return <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">Private</span>
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Health Insurance</h1>

      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b">
          <input
            type="text"
            placeholder="Search employee or provider..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full max-w-xs border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none"
          />
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 text-left text-gray-500">
              <th className="px-4 py-3 font-medium">Employee</th>
              <th className="px-4 py-3 font-medium">Provider</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Membership ID</th>
              <th className="px-4 py-3 font-medium">Monthly Contribution</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 font-medium text-gray-800">{r.employee}</td>
                <td className="px-4 py-3 text-gray-600">{r.provider}</td>
                <td className="px-4 py-3">{typeBadge(r.type)}</td>
                <td className="px-4 py-3 text-gray-600 font-mono text-xs">{r.membershipId}</td>
                <td className="px-4 py-3 text-gray-600">{r.monthlyContribution}</td>
                <td className="px-4 py-3">{statusBadge(r.status)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button className="text-green-600 hover:text-green-900 text-xs font-medium">Edit</button>
                    <button className="text-gray-400 hover:text-red-600 text-xs">Remove</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="p-8 text-center text-gray-400">No records found.</p>
        )}
      </div>

      <div className="mt-6 bg-white rounded-lg shadow p-6">
        <h2 className="font-semibold mb-3">Summary</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="border rounded-lg p-4">
            <p className="text-2xl font-bold text-gray-800">{records.filter((r) => r.status === 'active').length}</p>
            <p className="text-sm text-gray-500">Active memberships</p>
          </div>
          <div className="border rounded-lg p-4">
            <p className="text-2xl font-bold text-gray-800">{records.filter((r) => r.type === 'gesetzlich').length}</p>
            <p className="text-sm text-gray-500">Statutory (GKV)</p>
          </div>
          <div className="border rounded-lg p-4">
            <p className="text-2xl font-bold text-gray-800">{records.filter((r) => r.type === 'privat').length}</p>
            <p className="text-sm text-gray-500">Private (PKV)</p>
          </div>
          <div className="border rounded-lg p-4">
            <p className="text-2xl font-bold text-gray-800">€1,481.50</p>
            <p className="text-sm text-gray-500">Total employer cost / mo</p>
          </div>
        </div>
      </div>
    </div>
  )
}
