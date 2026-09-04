import { useState } from 'react'

interface OnboardingTask {
  id: string
  label: string
  category: string
  completed: boolean
  optional?: boolean
}

const defaultTasks: OnboardingTask[] = [
  { id: 'contract', label: 'Employment contract signed & uploaded', category: 'Documents', completed: false },
  { id: 'id', label: 'Personal ID / Passport copy collected', category: 'Documents', completed: false },
  { id: 'visa', label: 'Work visa / residency permit verified', category: 'Documents', completed: false, optional: true },
  { id: 'tax', label: 'Tax ID (Steuer-ID) collected', category: 'Tax & Social', completed: false },
  { id: 'tax-class', label: 'Tax class (Steuerklasse) confirmed', category: 'Tax & Social', completed: false },
  { id: 'ssn', label: 'Social security number (Sozialversicherungsnummer) collected', category: 'Tax & Social', completed: false },
  { id: 'health-insurance', label: 'Health insurance provider & membership confirmed', category: 'Tax & Social', completed: false },
  { id: 'bank', label: 'Bank account details (IBAN/BIC) collected', category: 'Payroll', completed: false },
  { id: 'religion', label: 'Religion/church tax preference recorded', category: 'Payroll', completed: false },
  { id: 'emergency', label: 'Emergency contact information collected', category: 'General', completed: false },
  { id: 'onboarding-doc', label: 'Onboarding packet reviewed & signed', category: 'General', completed: false },
]

const categories = ['Documents', 'Tax & Social', 'Payroll', 'General']

interface NewHire {
  id: number
  name: string
  position: string
  startDate: string
  status: 'pending' | 'active' | 'completed'
  progress: number
}

const mockHires: NewHire[] = [
  { id: 1, name: 'Felix Hoffmann', position: 'Koch', startDate: '2026-08-01', status: 'pending', progress: 20 },
  { id: 2, name: 'Greta Schulz', position: 'Servicekraft', startDate: '2026-07-15', status: 'active', progress: 55 },
  { id: 3, name: 'Hasan Yilmaz', position: 'Spüler', startDate: '2026-07-01', status: 'active', progress: 80 },
  { id: 4, name: 'Irene Bauer', position: 'Managerin', startDate: '2026-06-01', status: 'completed', progress: 100 },
]

export default function HROnboarding() {
  const [tasks, setTasks] = useState(defaultTasks)
  const [activeTab, setActiveTab] = useState<'checklist' | 'new-hires'>('checklist')
  const [selectedHire, setSelectedHire] = useState<NewHire | null>(null)
  const [showAddHire, setShowAddHire] = useState(false)

  const toggleTask = (id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)))
  }

  const completedCount = tasks.filter((t) => t.completed).length
  const progress = Math.round((completedCount / tasks.filter((t) => !t.optional).length) * 100)

  const statusColor = (status: NewHire['status']) => {
    if (status === 'pending') return 'bg-yellow-100 text-yellow-700'
    if (status === 'active') return 'bg-lilac-100 text-lilac-800'
    return 'bg-lilac-100 text-lilac-800'
  }

  const statusLabel = (status: NewHire['status']) => {
    if (status === 'pending') return 'Starting soon'
    if (status === 'active') return 'In progress'
    return 'Completed'
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">New Hire Onboarding</h1>

      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setActiveTab('checklist')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'checklist' ? 'bg-lilac-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Onboarding Checklist
        </button>
        <button
          onClick={() => setActiveTab('new-hires')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeTab === 'new-hires' ? 'bg-lilac-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          New Hires
        </button>
      </div>

      {activeTab === 'checklist' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-lg shadow p-6">
            <h2 className="font-semibold mb-4">Standard Onboarding Checklist</h2>
            <div className="mb-4 bg-gray-50 rounded-lg p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-gray-700">Overall Progress</span>
                <span className="text-sm text-gray-500">{completedCount}/{tasks.filter((t) => !t.optional).length} required tasks</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-lilac-800 h-2 rounded-full transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>

            {categories.map((cat) => {
              const catTasks = tasks.filter((t) => t.category === cat)
              if (catTasks.length === 0) return null
              return (
                <div key={cat} className="mb-4">
                  <h3 className="text-xs font-semibold uppercase text-gray-400 tracking-wider mb-2">{cat}</h3>
                  <ul className="space-y-1">
                    {catTasks.map((task) => (
                      <li key={task.id}>
                        <label className="flex items-start gap-3 p-2 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors">
                          <input
                            type="checkbox"
                            checked={task.completed}
                            onChange={() => toggleTask(task.id)}
                            className="mt-0.5"
                          />
                          <div>
                            <span className={`text-sm ${task.completed ? 'line-through text-gray-400' : 'text-gray-700'}`}>
                              {task.label}
                            </span>
                            {task.optional && <span className="text-xs text-gray-400 ml-2">(optional)</span>}
                          </div>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="font-semibold mb-3">Quick Actions</h2>
            <div className="space-y-3">
              <button className="w-full text-left p-3 border rounded-lg hover:bg-gray-50 transition-colors text-sm">
                <span className="font-medium text-gray-800">📄 Generate contract</span>
                <p className="text-gray-400 text-xs mt-0.5">Create an employment contract from template</p>
              </button>
              <button className="w-full text-left p-3 border rounded-lg hover:bg-gray-50 transition-colors text-sm">
                <span className="font-medium text-gray-800">📋 Print onboarding packet</span>
                <p className="text-gray-400 text-xs mt-0.5">Generate all forms for manual signature</p>
              </button>
              <button className="w-full text-left p-3 border rounded-lg hover:bg-gray-50 transition-colors text-sm">
                <span className="font-medium text-gray-800">✉️ Send welcome email</span>
                <p className="text-gray-400 text-xs mt-0.5">Email onboarding instructions to new hire</p>
              </button>
            </div>

            <h2 className="font-semibold mt-6 mb-3">Required Fields</h2>
            <ul className="space-y-2 text-sm">
              <li className="flex justify-between">
                <span className="text-gray-600">Tax ID</span>
                <span className="text-lilac-800">✓</span>
              </li>
              <li className="flex justify-between">
                <span className="text-gray-600">Social Security #</span>
                <span className="text-red-400">—</span>
              </li>
              <li className="flex justify-between">
                <span className="text-gray-600">Health Insurance</span>
                <span className="text-red-400">—</span>
              </li>
              <li className="flex justify-between">
                <span className="text-gray-600">Bank Account</span>
                <span className="text-lilac-800">✓</span>
              </li>
              <li className="flex justify-between">
                <span className="text-gray-600">Emergency Contact</span>
                <span className="text-red-400">—</span>
              </li>
            </ul>
          </div>
        </div>
      )}

      {activeTab === 'new-hires' && (
        <div className="bg-white rounded-lg shadow">
          <div className="p-4 border-b flex items-center justify-between">
            <p className="text-sm text-gray-500">{mockHires.length} upcoming or active hires</p>
            <button
              onClick={() => setShowAddHire(true)}
              className="px-3 py-1.5 bg-lilac-800 text-white rounded-lg text-sm hover:bg-lilac-900 transition-colors"
            >
              + Add New Hire
            </button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Position</th>
                <th className="px-4 py-3 font-medium">Start Date</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Progress</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {mockHires.map((hire) => (
                <tr
                  key={hire.id}
                  className={`hover:bg-gray-50 transition-colors cursor-pointer ${selectedHire?.id === hire.id ? 'bg-lilac-50' : ''}`}
                  onClick={() => setSelectedHire(hire)}
                >
                  <td className="px-4 py-3 font-medium text-gray-800">{hire.name}</td>
                  <td className="px-4 py-3 text-gray-600">{hire.position}</td>
                  <td className="px-4 py-3 text-gray-600">{hire.startDate}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${statusColor(hire.status)}`}>
                      {statusLabel(hire.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-24 bg-gray-200 rounded-full h-1.5">
                        <div className="bg-lilac-800 h-1.5 rounded-full" style={{ width: `${hire.progress}%` }} />
                      </div>
                      <span className="text-xs text-gray-400">{hire.progress}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button className="text-lilac-800 hover:text-lilac-800 text-xs font-medium">Open</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showAddHire && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setShowAddHire(false)}>
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold mb-4">Add New Hire</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                <input type="text" className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Position</label>
                <input type="text" className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
                <input type="date" className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-lilac-500 focus:outline-none" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setShowAddHire(false)} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                Cancel
              </button>
              <button onClick={() => setShowAddHire(false)} className="px-4 py-2 text-sm bg-lilac-800 text-white rounded-lg hover:bg-lilac-900 transition-colors">
                Add
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
