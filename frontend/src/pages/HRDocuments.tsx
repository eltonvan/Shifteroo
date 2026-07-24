import { useState } from 'react'

interface Document {
  id: number
  name: string
  type: string
  employee: string
  uploadedAt: string
  size: string
  status: 'valid' | 'expiring' | 'expired'
  expiresAt?: string
}

const mockDocs: Document[] = [
  { id: 1, name: 'Arbeitsvertrag_Müller.pdf', type: 'Contract', employee: 'Anna Müller', uploadedAt: '2026-01-15', size: '2.4 MB', status: 'valid' },
  { id: 2, name: 'Personalausweis_Schmidt.pdf', type: 'ID', employee: 'Ben Schmidt', uploadedAt: '2026-02-20', size: '1.1 MB', status: 'valid' },
  { id: 3, name: 'Aufenthaltserlaubnis_Khan.pdf', type: 'Visa', employee: 'Aisha Khan', uploadedAt: '2026-03-10', size: '1.8 MB', status: 'expiring', expiresAt: '2026-09-10' },
  { id: 4, name: 'Sozialversicherungsnachweis.pdf', type: 'Social Insurance', employee: 'Carl Jung', uploadedAt: '2025-11-05', size: '0.9 MB', status: 'valid' },
  { id: 5, name: 'Führungszeugnis_Weber.pdf', type: 'Certificate', employee: 'Dora Weber', uploadedAt: '2026-04-01', size: '1.3 MB', status: 'expired', expiresAt: '2026-04-01' },
  { id: 6, name: 'Gesundheitszeugnis_Fischer.pdf', type: 'Health Certificate', employee: 'Erik Fischer', uploadedAt: '2026-05-12', size: '0.7 MB', status: 'valid' },
]

const categories = ['All', 'Contract', 'ID', 'Visa', 'Social Insurance', 'Certificate', 'Health Certificate']

export default function HRDocuments() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')

  const filtered = mockDocs.filter(
    (d) =>
      (filter === 'All' || d.type === filter) &&
      (d.name.toLowerCase().includes(search.toLowerCase()) ||
        d.employee.toLowerCase().includes(search.toLowerCase())),
  )

  const statusBadge = (status: Document['status'], expiresAt?: string) => {
    if (status === 'valid') return <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Valid</span>
    if (status === 'expiring') return <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">Expires {expiresAt}</span>
    return <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">Expired</span>
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Documents</h1>
        <button className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-900 text-sm transition-colors flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Upload Document
        </button>
      </div>

      <div className="bg-white rounded-lg shadow mb-6">
        <div className="p-4 border-b flex flex-wrap items-center gap-3">
          <input
            type="text"
            placeholder="Search documents or employees..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 min-w-[200px] border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none"
          />
          <div className="flex gap-1 flex-wrap">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                  filter === cat ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 text-left text-gray-500">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Employee</th>
              <th className="px-4 py-3 font-medium">Uploaded</th>
              <th className="px-4 py-3 font-medium">Size</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((doc) => (
              <tr key={doc.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 font-medium text-gray-800">{doc.name}</td>
                <td className="px-4 py-3 text-gray-600">{doc.type}</td>
                <td className="px-4 py-3 text-gray-600">{doc.employee}</td>
                <td className="px-4 py-3 text-gray-500">{doc.uploadedAt}</td>
                <td className="px-4 py-3 text-gray-500">{doc.size}</td>
                <td className="px-4 py-3">{statusBadge(doc.status, doc.expiresAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button className="text-green-600 hover:text-green-900 text-xs font-medium">View</button>
                    <button className="text-gray-400 hover:text-red-600 text-xs">Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="p-8 text-center text-gray-400">No documents match your search.</p>
        )}
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="font-semibold mb-3">Document Categories</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Work Contracts', count: 12, icon: '📄' },
            { label: 'IDs & Passports', count: 8, icon: '🪪' },
            { label: 'Visas & Permits', count: 3, icon: '🌐' },
            { label: 'Certificates', count: 15, icon: '🎓' },
            { label: 'Health Documents', count: 7, icon: '🏥' },
            { label: 'Tax Forms', count: 10, icon: '💰' },
            { label: 'Bank Details', count: 9, icon: '🏦' },
            { label: 'Social Insurance', count: 11, icon: '🛡️' },
          ].map((cat) => (
            <div key={cat.label} className="border rounded-lg p-4 hover:bg-gray-50 transition-colors cursor-pointer">
              <span className="text-2xl">{cat.icon}</span>
              <p className="font-medium text-gray-800 mt-1">{cat.label}</p>
              <p className="text-sm text-gray-400">{cat.count} files</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
