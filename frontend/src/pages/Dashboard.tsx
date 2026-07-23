import React from 'react';
import { useQuery } from '@tanstack/react-query';

const Dashboard = () => {
  // Mock data - in real app, this would come from API calls
  const mockStats = {
    paidHours: 120,
    wages: 1800,
    sales: 45000,
    laborPercent: 18.5
  };

  const mockShifts = [
    { id: 1, employee: 'John Doe', startTime: '09:00', endTime: '17:00', status: 'upcoming' },
    { id: 2, employee: 'Jane Smith', startTime: '10:00', endTime: '18:00', status: 'upcoming' },
    { id: 3, employee: 'Mike Johnson', startTime: '11:00', endTime: '19:00', status: 'completed' }
  ];

  const mockNeedsReview = [
    { id: 1, employee: 'Sarah Wilson', type: 'Timecard', time: '2 hours ago' },
    { id: 2, employee: 'Tom Brown', type: 'Timecard', time: '4 hours ago' },
    { id: 3, employee: 'Lisa Davis', type: 'Availability', time: '1 day ago' }
  ];

  const mockUpcomingEvents = [
    { id: 1, title: 'Team Meeting', date: 'Today, 10:00 AM' },
    { id: 2, title: 'Birthday', employee: 'Emily Wilson', date: 'Tomorrow' }
  ];

  const mockRecommendations = [
    { id: 1, title: 'Add More Staff to Friday Shifts', description: 'Analyze upcoming schedule for overworked shifts.' },
    { id: 2, title: 'Run Compliance Report', description: 'Check break compliance for the past week.' }
  ];

  // Mock API call - we'll use react-query to fetch data
  const { data, isLoading } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: async () => {
      return Promise.resolve(mockStats);
    }
  });

  if (isLoading) {
    return <div className="p-6">Loading dashboard...</div>;
  }

  return (
    <div className="p-6">
      {/* Top Metrics Header */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
            <p className="text-gray-600">Thu, Jul 23</p>
          </div>
          
          <div className="flex space-x-4">
            <div className="text-center p-3 bg-blue-50 rounded-lg">
              <p className="text-sm text-gray-600">Paid Hours</p>
              <p className="text-xl font-bold">{mockStats.paidHours}</p>
            </div>
            <div className="text-center p-3 bg-green-50 rounded-lg">
              <p className="text-sm text-gray-600">Wages ($)</p>
              <p className="text-xl font-bold">{mockStats.wages}</p>
            </div>
            <div className="text-center p-3 bg-purple-50 rounded-lg">
              <p className="text-sm text-gray-600">Sales (+ Add)</p>
              <p className="text-xl font-bold">{mockStats.sales}</p>
            </div>
            <div className="text-center p-3 bg-orange-50 rounded-lg">
              <p className="text-sm text-gray-600">Labor %</p>
              <p className="text-xl font-bold">{mockStats.laborPercent}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* Shift Status Tabs */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex justify-between items-center mb-4">
          <div className="flex space-x-4">
            <button className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg font-medium">Now & Upcoming (3)</button>
            <button className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg">Completed (15)</button>
          </div>
          
          <select className="border rounded px-3 py-2">
            <option>Agenda View ▼</option>
            <option>Week View</option>
            <option>Day View</option>
          </select>
        </div>
        
        <div className="flex space-x-4 mt-4">
          <button className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700">
            Build a Schedule
          </button>
          <button className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50">
            Start Tracking Time
          </button>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Shift Agenda */}
        <div className="lg:col-span-2 bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-bold mb-4">Shift Agenda</h2>
          
          {mockShifts.map((shift) => (
            <div key={shift.id} className="flex items-center justify-between p-3 border-b hover:bg-gray-50">
              <div>
                <p className="font-medium">{shift.employee}</p>
                <p className="text-sm text-gray-600">
                  {shift.startTime} - {shift.endTime}
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                shift.status === 'upcoming' ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'
              }`}>
                {shift.status}
              </span>
            </div>
          ))}
        </div>

        {/* Action Widgets */}
        <div className="space-y-6">
          {/* Needs Review */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-bold mb-4">Needs Review</h2>
            <div className="space-y-3">
              {mockNeedsReview.map((item) => (
                <div key={item.id} className="flex items-start space-x-3 p-2 hover:bg-gray-50 rounded-lg">
                  <div className="bg-red-100 text-red-800 rounded-full w-6 h-6 flex items-center justify-center text-xs mt-1">!</div>
                  <div>
                    <p className="font-medium text-sm">{item.employee}</p>
                    <p className="text-xs text-gray-600">{item.type} - {item.time}</p>
                  </div>
                </div>
              ))}
            </div>
            <button className="mt-3 text-blue-600 text-sm font-medium">View All</button>
          </div>

          {/* Upcoming */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-bold mb-4">Upcoming</h2>
            <div className="space-y-3">
              {mockUpcomingEvents.map((event) => (
                <div key={event.id} className="flex items-start space-x-3 p-2 hover:bg-gray-50 rounded-lg">
                  <div className="bg-blue-100 text-blue-800 rounded-full w-6 h-6 flex items-center justify-center text-xs mt-1">📅</div>
                  <div>
                    <p className="font-medium text-sm">{event.title}</p>
                    <p className="text-xs text-gray-600">{event.date}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recommendations */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-bold mb-4">Recommendations</h2>
            <div className="space-y-4">
              {mockRecommendations.map((rec) => (
                <div key={rec.id} className="p-3 border border-gray-200 rounded-lg hover:bg-gray-50">
                  <h3 className="font-medium text-sm">{rec.title}</h3>
                  <p className="text-xs text-gray-600 mt-1">{rec.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;