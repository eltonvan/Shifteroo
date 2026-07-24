import { useState } from 'react'

interface RetirementPlan {
  id: number
  name: string
  type: string
  contributionRate: string
  employeeContribution: string
  employerContribution: string
  enrolled: boolean
}

const plans: RetirementPlan[] = [
  { id: 1, name: 'Gesetzliche Rentenversicherung', type: 'Statutory Pension', contributionRate: '18.6%', employeeContribution: '9.3%', employerContribution: '9.3%', enrolled: true },
  { id: 2, name: 'Betriebliche Altersversorgung (bAV)', type: 'Company Pension', contributionRate: '4.8%', employeeContribution: '2.4%', employerContribution: '2.4%', enrolled: true },
  { id: 3, name: 'Riester-Rente', type: 'Private Pension', contributionRate: '4.0%', employeeContribution: '4.0%', employerContribution: '0%', enrolled: false },
  { id: 4, name: 'Rürup-Rente', type: 'Private Pension', contributionRate: '0%', employeeContribution: '0%', employerContribution: '0%', enrolled: false },
]

interface EmployeeEnrollment {
  name: string
  department: string
  gesRente: boolean
  bAV: boolean
}

const employees: EmployeeEnrollment[] = [
  { name: 'Anna Müller', department: 'Kitchen', gesRente: true, bAV: true },
  { name: 'Ben Schmidt', department: 'Service', gesRente: true, bAV: false },
  { name: 'Aisha Khan', department: 'Kitchen', gesRente: true, bAV: true },
  { name: 'Carl Jung', department: 'Management', gesRente: true, bAV: true },
]

export default function HRRetirement() {
  const [selectedTab, setSelectedTab] = useState<'plans' | 'enrollment'>('plans')

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Retirement & Pensions</h1>

      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setSelectedTab('plans')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            selectedTab === 'plans' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Retirement Plans
        </button>
        <button
          onClick={() => setSelectedTab('enrollment')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            selectedTab === 'enrollment' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          Employee Enrollment
        </button>
      </div>

      {selectedTab === 'plans' && (
        <div className="grid gap-4">
          {plans.map((plan) => (
            <div key={plan.id} className="bg-white rounded-lg shadow p-5 flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-gray-800">{plan.name}</h3>
                <p className="text-sm text-gray-500">{plan.type}</p>
                <div className="flex gap-4 mt-2 text-sm">
                  <div>
                    <span className="text-gray-400">Total: </span>
                    <span className="font-medium">{plan.contributionRate}</span>
                  </div>
                  <div>
                    <span className="text-gray-400">Employee: </span>
                    <span className="font-medium">{plan.employeeContribution}</span>
                  </div>
                  <div>
                    <span className="text-gray-400">Employer: </span>
                    <span className="font-medium">{plan.employerContribution}</span>
                  </div>
                </div>
              </div>
              <span className={`text-xs px-3 py-1 rounded-full ${
                plan.enrolled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
              }`}>
                {plan.enrolled ? 'Active' : 'Not enrolled'}
              </span>
            </div>
          ))}
        </div>
      )}

      {selectedTab === 'enrollment' && (
        <div className="bg-white rounded-lg shadow">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-4 py-3 font-medium">Employee</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">Gesetzliche RV</th>
                <th className="px-4 py-3 font-medium">bAV</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {employees.map((emp) => (
                <tr key={emp.name} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-800">{emp.name}</td>
                  <td className="px-4 py-3 text-gray-600">{emp.department}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${emp.gesRente ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                      {emp.gesRente ? 'Enrolled' : '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${emp.bAV ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                      {emp.bAV ? 'Enrolled' : '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button className="text-green-600 hover:text-green-900 text-xs font-medium">Manage</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
