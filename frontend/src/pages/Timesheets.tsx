import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

const Timesheets = () => {
  const [activeTab, setActiveTab] = useState<'daily' | 'pay-period'>('daily');
  const [dateFilter, setDateFilter] = useState<string>('2026-07-23');
  const [filterStatus, setFilterStatus] = useState<'all' | 'needs-review'>('all');

  // Mock data
  const mockTimecards = [
    {
      id: 1,
      employee: 'John Doe',
      workedHours: '8.5',
      scheduledHours: '8.0',
      paidBreaks: '0.5',
      unpaidBreaks: '0.0',
      issues: ['No lunch break'],
      status: 'pending'
    },
    {
      id: 2,
      employee: 'Jane Smith',
      workedHours: '7.0',
      scheduledHours: '8.0',
      paidBreaks: '0.0',
      unpaidBreaks: '1.0',
      issues: ['Missing break', 'Late clock-in'],
      status: 'approved'
    },
    {
      id: 3,
      employee: 'Mike Johnson',
      workedHours: '9.5',
      scheduledHours: '8.0',
      paidBreaks: '0.5',
      unpaidBreaks: '1.0',
      issues: ['Overtime limit'],
      status: 'rejected'
    }
  ];

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['timesheets'],
    queryFn: async () => {
      return Promise.resolve(mockTimecards);
    }
  });

  if (isLoading) {
    return <div className="p-6">Loading timesheets...</div>;
  }

  return (
    <div className="p-6">
      {/* Tabs */}
      <div className="mb-6">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8">
            <button
              onClick={() => setActiveTab('daily')}
              className={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'daily'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Daily review
            </button>
            <button
              onClick={() => setActiveTab('pay-period')}
              className={`py-4 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'pay-period'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Pay period review
            </button>
          </nav>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white rounded-lg shadow p-4 mb-6 flex justify-between items-center">
        <div className="flex items-center space-x-4">
          <button className="p-2 hover:bg-gray-100 rounded">
            <span className="text-xl">{'<'}</span>
          </button>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="border rounded px-3 py-2 text-sm"
          />
          <button className="p-2 hover:bg-gray-100 rounded">
            <span className="text-xl">{'>'}</span>
          </button>
        </div>

        <div className="flex space-x-4">
          <button 
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1 text-sm rounded ${
              filterStatus === 'all' ? 'bg-blue-500 text-white' : 'bg-gray-200'
            }`}
          >
            All
          </button>
          <button 
            onClick={() => setFilterStatus('needs-review')}
            className={`px-3 py-1 text-sm rounded ${
              filterStatus === 'needs-review' ? 'bg-blue-500 text-white' : 'bg-gray-200'
            }`}
          >
            Needs review
          </button>
          <button className="flex items-center space-x-1 px-3 py-1 bg-gray-200 rounded text-sm">
            <span>Filters ▼</span>
          </button>
        </div>
      </div>

      {/* Timesheet Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Team member</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Worked</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total paid breaks</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total unpaid breaks</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Issues</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {data?.map((timecard) => (
              <tr key={timecard.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="bg-blue-100 rounded-full w-8 h-8 flex items-center justify-center text-sm font-medium text-blue-800 mr-3">
                      {timecard.employee.charAt(0)}
                    </div>
                    <span className="font-medium">{timecard.employee}</span>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div>
                    <p className="text-sm font-medium">{timecard.workedHours} hrs</p>
                    <p className="text-xs text-gray-500">Scheduled: {timecard.scheduledHours} hrs</p>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className="text-sm">{timecard.paidBreaks}</span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className="text-sm">{timecard.unpaidBreaks}</span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <ul className="text-sm">
                    {timecard.issues.map((issue, index) => (
                      <li key={index} className="flex items-center">
                        <span className="text-red-500 mr-1">•</span>
                        {issue}
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                  <div className="flex space-x-2">
                    <button className="text-blue-600 hover:text-blue-900">Approve</button>
                    <button className="text-gray-600 hover:text-gray-900">Edit</button>
                    <button className="text-red-600 hover:text-red-900">Reject</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Timesheets;