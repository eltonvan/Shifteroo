import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

const SchedulingSettings = () => {
  const [formData, setFormData] = useState({
    enforcement: true,
    alerts: true,
    events: true
  });

  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    // Simulate API call
    setTimeout(() => {
      setIsLoading(false);
      alert('Scheduling settings saved successfully');
    }, 1000);
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Scheduling Settings</h1>
      
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow p-6 max-w-2xl">
        <div className="mb-6">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={formData.enforcement}
              onChange={(e) => setFormData({...formData, enforcement: e.target.checked})}
              className="mr-2"
            />
            <span>Enforce schedule adherence</span>
          </label>
          <p className="text-sm text-gray-600 ml-5">Require employees to follow their scheduled shifts</p>
        </div>
        
        <div className="mb-6">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={formData.alerts}
              onChange={(e) => setFormData({...formData, alerts: e.target.checked})}
              className="mr-2"
            />
            <span>Enable scheduling alerts</span>
          </label>
          <p className="text-sm text-gray-600 ml-5">Send notifications for schedule changes and shifts</p>
        </div>
        
        <div className="mb-6">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={formData.events}
              onChange={(e) => setFormData({...formData, events: e.target.checked})}
              className="mr-2"
            />
            <span>Allow shift events and trades</span>
          </label>
          <p className="text-sm text-gray-600 ml-5">Enable employees to trade shifts or request time off</p>
        </div>
        
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {isLoading ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default SchedulingSettings;