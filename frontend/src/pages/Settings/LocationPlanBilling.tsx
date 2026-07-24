import { useState } from 'react'

const plans = [
  { id: 'FREE', name: 'Free', price: '0', employees: 5, locations: 1 },
  { id: 'STARTER', name: 'Starter', price: '39', employees: 25, locations: 1 },
  { id: 'PREMIUM', name: 'Premium', price: '89', employees: 999, locations: 5 },
]

export default function LocationPlanBilling() {
  const [selectedPlan, setSelectedPlan] = useState('STARTER')

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Plan & Billing</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {plans.map((plan) => (
          <div
            key={plan.id}
            onClick={() => setSelectedPlan(plan.id)}
            className={`bg-white rounded-lg shadow p-6 cursor-pointer border-2 transition-colors ${
              selectedPlan === plan.id ? 'border-green-600' : 'border-transparent'
            }`}
          >
            <h3 className="text-lg font-bold">{plan.name}</h3>
            <p className="text-3xl font-bold mt-2">
              €{plan.price}<span className="text-sm font-normal text-gray-500">/mo</span>
            </p>
            <ul className="mt-4 space-y-2 text-sm text-gray-600">
              <li>✓ Up to {plan.employees} employees</li>
              <li>✓ Up to {plan.locations} location{plan.locations > 1 ? 's' : ''}</li>
              <li>✓ Time clock & scheduling</li>
              {plan.id !== 'FREE' && <li>✓ DATEV export</li>}
              {plan.id === 'PREMIUM' && <li>✓ AI insights</li>}
            </ul>
          </div>
        ))}
      </div>
      <div className="bg-white rounded-lg shadow p-6 max-w-2xl">
        <h3 className="font-semibold mb-4">Payment Method</h3>
        <p className="text-sm text-gray-500 mb-4">No payment method on file. You are currently on the Free plan.</p>
        <button className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-900 transition-colors">
          Add Payment Method
        </button>
      </div>
    </div>
  )
}
