import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

const Sidebar = () => {
  const [isHomeCollapsed, setIsHomeCollapsed] = useState(false);
  const [isTeamCollapsed, setIsTeamCollapsed] = useState(false);
  const [isShiftsCollapsed, setIsShiftsCollapsed] = useState(false);
  const [isHrCollapsed, setIsHrCollapsed] = useState(false);
  const [isOperationsCollapsed, setIsOperationsCollapsed] = useState(false);
  const [isSettingsCollapsed, setIsSettingsCollapsed] = useState(false);
  
  const location = useLocation();

  // Check if a route is active
  const isActive = (path: string) => {
    return location.pathname === path;
  };

  const sidebarItems = [
    {
      id: 'home',
      title: 'Home',
      icon: '🏠',
      collapsed: isHomeCollapsed,
      onToggle: () => setIsHomeCollapsed(!isHomeCollapsed),
      items: [
        { path: '/dashboard', title: 'Manager View' },
        { path: '/my-week', title: 'My Week' },
      ]
    },
    {
      id: 'team',
      title: 'Team',
      icon: '👥',
      collapsed: isTeamCollapsed,
      onToggle: () => setIsTeamCollapsed(!isTeamCollapsed),
      items: [
        { path: '/roster', title: 'Roster List' },
        { path: '/employees', title: 'Employee Profiles' },
        { path: '/wages', title: 'Wages' },
        { path: '/contracts', title: 'Contract Types' },
      ]
    },
    {
      id: 'shifts',
      title: 'Shifts',
      icon: '📅',
      collapsed: isShiftsCollapsed,
      onToggle: () => setIsShiftsCollapsed(!isShiftsCollapsed),
      items: [
        { path: '/schedule', title: 'Schedule' },
        { path: '/time-off', title: 'Time Off' },
        { path: '/my-availability', title: 'My Availability' },
        { path: '/team-availability', title: 'Team Availability' },
      ]
    },
    {
      id: 'timesheets',
      title: 'Timesheets',
      icon: '📝',
      path: '/timesheets',
      items: []
    },
    {
      id: 'hire',
      title: 'Hire',
      icon: '👨‍💼',
      path: '/hire',
      items: []
    },
    {
      id: 'hr',
      title: 'HR',
      icon: '📋',
      collapsed: isHrCollapsed,
      onToggle: () => setIsHrCollapsed(!isHrCollapsed),
      items: [
        { path: '/documents', title: 'Documents' },
        { path: '/onboarding', title: 'New Hire Onboarding' },
        { path: '/retirement', title: 'Retirement' },
        { path: '/health-insurance', title: 'Health Insurance' },
      ]
    },
    {
      id: 'operations',
      title: 'Operations',
      icon: '⚙️',
      collapsed: isOperationsCollapsed,
      onToggle: () => setIsOperationsCollapsed(!isOperationsCollapsed),
      items: [
        { path: '/task-manager', title: 'Task Manager' },
        { path: '/manager-log', title: 'Manager Log' },
        { path: '/reports', title: 'Reports' },
      ]
    },
    {
      id: 'settings',
      title: 'Settings',
      icon: '🔧',
      collapsed: isSettingsCollapsed,
      onToggle: () => setIsSettingsCollapsed(!isSettingsCollapsed),
      items: [
        { 
          path: '/settings/location', 
          title: 'Location', 
          subItems: [
            { path: '/settings/location/basic-info', title: 'Basic info' },
            { path: '/settings/location/pos-connection', title: 'POS connection' },
            { path: '/settings/location/plan-billing', title: 'Plan & billing' },
          ]
        },
        { 
          path: '/settings/scheduling', 
          title: 'Scheduling', 
          subItems: [
            { path: '/settings/scheduling/enforcement', title: 'Schedule enforcement' },
            { path: '/settings/scheduling/alerts', title: 'Alerts & permissions' },
            { path: '/settings/scheduling/events', title: 'Events & trades' },
          ]
        },
        { 
          path: '/settings/time-tracking', 
          title: 'Time tracking', 
          subItems: [
            { path: '/settings/time-tracking/options', title: 'Time clock options' },
            { path: '/settings/time-tracking/overtime', title: 'Overtime' },
            { path: '/settings/time-tracking/breaks', title: 'Breaks & compliance' },
          ]
        },
        { 
          path: '/settings/payroll', 
          title: 'Payroll', 
          subItems: [
            { path: '/settings/payroll/settings', title: 'Payroll settings' },
          ]
        },
        { 
          path: '/settings/tips', 
          title: 'Tips', 
          subItems: [
            { path: '/settings/tips/settings', title: 'Tip settings' },
          ]
        }
      ]
    }
  ];

  return (
    <div className="w-64 bg-white shadow-lg h-screen flex flex-col fixed">
      {/* Header */}
      <div className="p-4 border-b">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="bg-blue-600 text-white p-2 rounded-lg">TC</div>
            <span className="font-bold">TimeClock</span>
          </div>
          <select className="text-sm border rounded px-2 py-1 bg-gray-50">
            <option>Nhe</option>
          </select>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-2">
        <ul className="space-y-1">
          {sidebarItems.map((item) => (
            <li key={item.id}>
              {item.path ? (
                // Single item navigation
                <Link 
                  to={item.path}
                  className={`flex items-center justify-between p-3 rounded-lg ${
                    isActive(item.path) ? 'bg-blue-50 text-blue-600' : 'hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <span>{item.icon}</span>
                    <span>{item.title}</span>
                  </div>
                </Link>
              ) : (
                // Collapsible navigation
                <div>
                  <button 
                    onClick={item.onToggle}
                    className={`w-full flex items-center justify-between p-3 rounded-lg ${
                      isActive(item.items?.[0]?.path || '') ? 'bg-blue-50 text-blue-600' : 'hover:bg-gray-100'
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <span>{item.icon}</span>
                      <span>{item.title}</span>
                    </div>
                    <span>{item.collapsed ? '▶' : '▼'}</span>
                  </button>
                  
                  {!item.collapsed && item.items && (
                    <ul className="ml-8 mt-1 space-y-1">
                      {item.items.map((subItem) => {
                        if (subItem.subItems) {
                          // Nested submenu items
                          const isSubItemActive = subItem.path === location.pathname;
                          return (
                            <li key={subItem.path}>
                              <Link 
                                to={subItem.path}
                                className={`block p-2 rounded ${isSubItemActive ? 'bg-blue-100 text-blue-600' : 'hover:bg-gray-100'}`}
                              >
                                {subItem.title}
                              </Link>
                            </li>
                          );
                        }
                        return (
                          <li key={subItem.path}>
                            <Link 
                              to={subItem.path}
                              className={`block p-2 rounded ${isActive(subItem.path) ? 'bg-blue-100 text-blue-600' : 'hover:bg-gray-100'}`}
                            >
                              {subItem.title}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {/* Footer */}
      <div className="p-4 border-t text-xs text-gray-500">
        TimeClock v1.0
      </div>
    </div>
  );
};

export default Sidebar;