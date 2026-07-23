import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

const TaskManager = () => {
  const [tasks, setTasks] = useState([
    {
      id: 1,
      title: 'Clean tables',
      description: 'Clean all tables in the dining area',
      assignedTo: 'John Doe',
      frequency: 'daily',
      completed: false
    },
    {
      id: 2,
      title: 'Update inventory',
      description: 'Check and update inventory levels',
      assignedTo: 'Jane Smith',
      frequency: 'weekly',
      completed: true
    },
    {
      id: 3,
      title: 'Sanitize restroom',
      description: 'Deep clean and sanitize restroom facilities',
      assignedTo: 'Mike Johnson',
      frequency: 'daily',
      completed: false
    }
  ]);

  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    assignedTo: '',
    frequency: 'daily'
  });

  const [isAddingTask, setIsAddingTask] = useState(false);

  const toggleTaskCompletion = (id: number) => {
    setTasks(tasks.map(task => 
      task.id === id ? { ...task, completed: !task.completed } : task
    ));
  };

  const addNewTask = () => {
    if (newTask.title.trim() && newTask.assignedTo.trim()) {
      const task = {
        id: tasks.length + 1,
        title: newTask.title,
        description: newTask.description,
        assignedTo: newTask.assignedTo,
        frequency: newTask.frequency,
        completed: false
      };
      
      setTasks([...tasks, task]);
      setNewTask({ title: '', description: '', assignedTo: '', frequency: 'daily' });
      setIsAddingTask(false);
    }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Task Manager</h1>
        <button 
          onClick={() => setIsAddingTask(!isAddingTask)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Add Task
        </button>
      </div>

      {/* Add New Task Form */}
      {isAddingTask && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-bold mb-4">Create New Task</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Task Title</label>
              <input
                type="text"
                value={newTask.title}
                onChange={(e) => setNewTask({...newTask, title: e.target.value})}
                className="w-full border rounded px-3 py-2"
                placeholder="Enter task title"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Assigned To</label>
              <input
                type="text"
                value={newTask.assignedTo}
                onChange={(e) => setNewTask({...newTask, assignedTo: e.target.value})}
                className="w-full border rounded px-3 py-2"
                placeholder="Employee name"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Frequency</label>
              <select
                value={newTask.frequency}
                onChange={(e) => setNewTask({...newTask, frequency: e.target.value})}
                className="w-full border rounded px-3 py-2"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={newTask.description}
                onChange={(e) => setNewTask({...newTask, description: e.target.value})}
                className="w-full border rounded px-3 py-2"
                placeholder="Task description"
                rows={2}
              />
            </div>
          </div>
          
          <div className="flex space-x-3">
            <button 
              onClick={addNewTask}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Save Task
            </button>
            <button 
              onClick={() => setIsAddingTask(false)}
              className="px-4 py-2 bg-gray-200 rounded-lg hover:bg-gray-300"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Task List */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Task</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Assigned To</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Frequency</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {tasks.map((task) => (
              <tr key={task.id} className="hover:bg-gray-50">
                <td className="px-6 py-4">
                  <div>
                    <p className="font-medium">{task.title}</p>
                    <p className="text-sm text-gray-500">{task.description}</p>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className="text-sm">{task.assignedTo}</span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800">
                    {task.frequency}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <button 
                    onClick={() => toggleTaskCompletion(task.id)}
                    className={`px-3 py-1 rounded-full text-xs ${
                      task.completed 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-gray-100 text-gray-800'
                    }`}
                  >
                    {task.completed ? 'Completed' : 'Pending'}
                  </button>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                  <div className="flex space-x-2">
                    <button className="text-blue-600 hover:text-blue-900">Edit</button>
                    <button className="text-red-600 hover:text-red-900">Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        
        {tasks.length === 0 && (
          <div className="p-8 text-center text-gray-500">
            No tasks found. Add your first task to get started!
          </div>
        )}
      </div>
    </div>
  );
};

export default TaskManager;