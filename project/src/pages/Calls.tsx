import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import { Calendar, Users, AlertCircle, Video, Clock, Plus, X } from 'lucide-react';

type Call = Database['public']['Tables']['calls']['Row'];
type Client = Database['public']['Tables']['clients']['Row'];
type Task = Database['public']['Tables']['tasks']['Row'];
type Project = Database['public']['Tables']['projects']['Row'];

interface CallWithDetails extends Call {
  client: Client | null;
}

interface TaskWithProject extends Task {
  project: Project | null;
}

interface CallsProps {
  initialCallId?: string | null;
}

export default function Calls({ initialCallId }: CallsProps) {
  const [calls, setCalls] = useState<CallWithDetails[]>([]);
  const [selectedCall, setSelectedCall] = useState<CallWithDetails | null>(null);
  const [tasks, setTasks] = useState<TaskWithProject[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    due_date: '',
    priority: 'MEDIUM',
    status: 'OPEN',
    project_id: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (initialCallId && calls.length > 0) {
      const call = calls.find(c => c.id === initialCallId);
      if (call) {
        setSelectedCall(call);
      }
    }
  }, [initialCallId, calls]);

  const loadData = async () => {
    setLoading(true);
    setError(null);

    const [callsResult, clientsResult, tasksResult, projectsResult] = await Promise.all([
      supabase
        .from('calls')
        .select('*')
        .gte('start_time', new Date().toISOString())
        .order('start_time', { ascending: true }),
      supabase.from('clients').select('*'),
      supabase.from('tasks').select('*'),
      supabase.from('projects').select('*'),
    ]);

    if (callsResult.error) {
      setError(`Error loading calls: ${callsResult.error.message}`);
      setLoading(false);
      return;
    }

    if (clientsResult.error) {
      setError(`Error loading clients: ${clientsResult.error.message}`);
      setLoading(false);
      return;
    }

    if (tasksResult.error) {
      setError(`Error loading tasks: ${tasksResult.error.message}`);
      setLoading(false);
      return;
    }

    if (projectsResult.error) {
      setError(`Error loading projects: ${projectsResult.error.message}`);
      setLoading(false);
      return;
    }

    if (callsResult.data && clientsResult.data && tasksResult.data && projectsResult.data) {
      const clientMap = new Map(clientsResult.data.map(c => [c.id, c]));
      const projectMap = new Map(projectsResult.data.map(p => [p.id, p]));

      const callsWithDetails: CallWithDetails[] = callsResult.data.map(call => ({
        ...call,
        client: call.client_id ? clientMap.get(call.client_id) || null : null,
      }));

      const tasksWithProjects: TaskWithProject[] = tasksResult.data.map(task => ({
        ...task,
        project: task.project_id ? projectMap.get(task.project_id) || null : null,
      }));

      setCalls(callsWithDetails);
      setClients(clientsResult.data);
      setTasks(tasksWithProjects);
      setProjects(projectsResult.data);
    }

    setLoading(false);
  };

  const handleAssignClient = async (callId: string, clientId: string) => {
    const { error } = await supabase
      .from('calls')
      .update({ client_id: clientId })
      .eq('id', callId);

    if (!error) {
      loadData();
    }
  };

  const handleTaskStatusUpdate = async (taskId: string, newStatus: string) => {
    const { error } = await supabase
      .from('tasks')
      .update({
        status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId);

    if (!error) {
      await loadData();
    }
  };

  const handleTaskPriorityUpdate = async (taskId: string, newPriority: string | null) => {
    const { error } = await supabase
      .from('tasks')
      .update({
        priority: newPriority,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId);

    if (!error) {
      await loadData();
    }
  };

  const handleAddTask = async () => {
    if (!selectedCall?.client || !newTask.title.trim()) return;

    const { error } = await supabase
      .from('tasks')
      .insert({
        title: newTask.title.trim(),
        description: newTask.description.trim() || null,
        due_date: newTask.due_date || null,
        priority: newTask.priority || null,
        status: newTask.status,
        client_id: selectedCall.client.id,
        project_id: newTask.project_id || null,
        source: 'MANUAL',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

    if (!error) {
      setNewTask({
        title: '',
        description: '',
        due_date: '',
        priority: 'MEDIUM',
        status: 'OPEN',
        project_id: '',
      });
      setShowAddTask(false);
      await loadData();
    }
  };

  const getClientTasks = (clientId: string) => {
    const now = new Date();

    const clientProjectIds = projects
      .filter(p => p.client_id === clientId)
      .map(p => p.id);

    const clientTasks = tasks.filter(t =>
      (t.client_id === clientId || (t.project_id && clientProjectIds.includes(t.project_id)))
      && t.status !== 'COMPLETED'
    );

    const overdue = clientTasks.filter(t => t.due_date && new Date(t.due_date) < now);
    const today = clientTasks.filter(t => {
      if (!t.due_date) return false;
      const dueDate = new Date(t.due_date);
      return dueDate.toDateString() === now.toDateString();
    });
    const next7Days = clientTasks.filter(t => {
      if (!t.due_date) return false;
      const dueDate = new Date(t.due_date);
      const diff = dueDate.getTime() - now.getTime();
      return diff > 0 && diff <= 7 * 24 * 60 * 60 * 1000 && !today.includes(t);
    });
    const noDueDate = clientTasks.filter(t => !t.due_date);

    return { overdue, today, next7Days, noDueDate, all: clientTasks };
  };

  const formatDateTime = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  const formatCallDate = (date: string) => {
    const callDate = new Date(date);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (callDate.toDateString() === today.toDateString()) {
      return 'Today';
    } else if (callDate.toDateString() === tomorrow.toDateString()) {
      return 'Tomorrow';
    } else {
      return callDate.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
    }
  };

  const formatCallTime = (start: string, end: string) => {
    const startTime = new Date(start).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    const endTime = new Date(end).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    return `${startTime} - ${endTime}`;
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      OPEN: 'bg-blue-100 text-blue-800',
      IN_PROGRESS: 'bg-purple-100 text-purple-800',
      ON_HOLD: 'bg-gray-100 text-gray-800',
      COMPLETED: 'bg-green-100 text-green-800',
    };
    return styles[status as keyof typeof styles] || 'bg-gray-100 text-gray-800';
  };

  const getPriorityStyle = (priority: string | null) => {
    if (!priority) {
      return { bg: '#f3f4f6', color: '#1f2937' };
    }
    const styles = {
      LOW: { bg: '#f3f4f6', color: '#1f2937' },
      MEDIUM: { bg: '#dbeafe', color: '#1e40af' },
      HIGH: { bg: '#fed7aa', color: '#c2410c' },
      CRITICAL: { bg: '#fecaca', color: '#991b1b' },
    };
    return styles[priority as keyof typeof styles] || { bg: '#f3f4f6', color: '#1f2937' };
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-gray-500">Loading calls...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6">
          <h2 className="text-lg font-semibold text-red-900 mb-2">Error Loading Data</h2>
          <p className="text-red-700">{error}</p>
          <button
            onClick={loadData}
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Upcoming Calls</h1>
        <p className="text-gray-600 mt-1">Scheduled meetings and their associated tasks</p>
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          {calls.length === 0 ? (
            <div className="bg-white rounded-lg shadow p-12 text-center text-gray-500">
              No upcoming calls scheduled
            </div>
          ) : (
            calls.map((call) => (
              <div
                key={call.id}
                onClick={() => setSelectedCall(call)}
                className={`bg-white rounded-lg shadow p-5 cursor-pointer transition-all ${
                  selectedCall?.id === call.id ? 'ring-2 ring-blue-500' : 'hover:shadow-md'
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">{call.title}</h3>
                    {call.client ? (
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-blue-600">{call.client.name}</span>
                        {call.client.internal_code && (
                          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                            {call.client.internal_code}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs">
                          Unmapped
                        </span>
                        <select
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            if (e.target.value) {
                              handleAssignClient(call.id, e.target.value);
                            }
                          }}
                          className="text-xs px-2 py-1 border border-gray-300 rounded"
                        >
                          <option value="">Assign client</option>
                          {clients.map(client => (
                            <option key={client.id} value={client.id}>{client.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 mb-3">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Calendar className="w-4 h-4" />
                    <span>{formatCallDate(call.start_time)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Clock className="w-4 h-4" />
                    <span>{formatCallTime(call.start_time, call.end_time)}</span>
                  </div>
                  {call.attendees && Array.isArray(call.attendees) && call.attendees.length > 0 && (
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Users className="w-4 h-4" />
                      <span>{call.attendees.length} attendee{call.attendees.length !== 1 ? 's' : ''}</span>
                    </div>
                  )}
                </div>

                {call.meeting_link && (
                  <a
                    href={call.meeting_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-center gap-2 w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                  >
                    <Video className="w-4 h-4" />
                    Join Meeting
                  </a>
                )}
              </div>
            ))
          )}
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          {selectedCall ? (
            <>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold text-gray-900">
                  Tasks for {selectedCall.client?.name || 'Unmapped Call'}
                </h2>
                {selectedCall.client && (
                  <button
                    onClick={() => setShowAddTask(!showAddTask)}
                    className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                  >
                    {showAddTask ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    {showAddTask ? 'Cancel' : 'Add Task'}
                  </button>
                )}
              </div>

              {showAddTask && selectedCall.client && (
                <div className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900 mb-3">New Task</h3>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Title *
                      </label>
                      <input
                        type="text"
                        value={newTask.title}
                        onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Task title"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Description
                      </label>
                      <textarea
                        value={newTask.description}
                        onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Task description"
                        rows={2}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Project
                        </label>
                        <select
                          value={newTask.project_id}
                          onChange={(e) => setNewTask({ ...newTask, project_id: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="">No Project</option>
                          {projects
                            .filter(p => p.client_id === selectedCall.client?.id)
                            .map(project => (
                              <option key={project.id} value={project.id}>
                                {project.name}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Due Date
                        </label>
                        <input
                          type="date"
                          value={newTask.due_date}
                          onChange={(e) => setNewTask({ ...newTask, due_date: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Priority
                        </label>
                        <select
                          value={newTask.priority}
                          onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="">No Priority</option>
                          <option value="LOW">Low</option>
                          <option value="MEDIUM">Medium</option>
                          <option value="HIGH">High</option>
                          <option value="CRITICAL">Critical</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          Status
                        </label>
                        <select
                          value={newTask.status}
                          onChange={(e) => setNewTask({ ...newTask, status: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="OPEN">Open</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="ON_HOLD">On Hold</option>
                          <option value="COMPLETED">Completed</option>
                        </select>
                      </div>
                    </div>

                    <button
                      onClick={handleAddTask}
                      disabled={!newTask.title.trim()}
                      className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium disabled:bg-gray-300 disabled:cursor-not-allowed"
                    >
                      Create Task
                    </button>
                  </div>
                </div>
              )}

              {selectedCall.client ? (
                (() => {
                  const { overdue, today, next7Days, noDueDate } = getClientTasks(selectedCall.client.id);
                  const hasNoTasks = overdue.length === 0 && today.length === 0 && next7Days.length === 0 && noDueDate.length === 0;

                  if (hasNoTasks) {
                    return (
                      <div className="text-center py-12 text-gray-500">
                        No outstanding tasks for this client
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-6">
                      {overdue.length > 0 && (
                        <div>
                          <h3 className="text-sm font-semibold text-red-700 mb-3 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4" />
                            Overdue ({overdue.length})
                          </h3>
                          <div className="space-y-3">
                            {overdue.map(task => {
                              const priorityStyle = getPriorityStyle(task.priority);
                              return (
                                <div key={task.id} className="p-4 bg-red-50 border border-red-200 rounded-lg">
                                  <div className="flex items-start justify-between mb-2">
                                    <span className="font-medium text-gray-900 flex-1">{task.title}</span>
                                  </div>

                                  {task.project && (
                                    <div className="mb-2 inline-block px-2 py-1 bg-white rounded text-xs font-medium text-gray-700 border border-gray-200">
                                      {task.project.name}
                                    </div>
                                  )}

                                  <div className="flex gap-2 mb-2">
                                    <select
                                      value={task.status}
                                      onChange={(e) => handleTaskStatusUpdate(task.id, e.target.value)}
                                      className={`px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${getStatusBadge(task.status)}`}
                                    >
                                      <option value="OPEN">OPEN</option>
                                      <option value="IN_PROGRESS">IN PROGRESS</option>
                                      <option value="ON_HOLD">ON HOLD</option>
                                      <option value="COMPLETED">COMPLETED</option>
                                    </select>

                                    <select
                                      value={task.priority || ''}
                                      onChange={(e) => handleTaskPriorityUpdate(task.id, e.target.value || null)}
                                      className="px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                      style={{ backgroundColor: priorityStyle.bg, color: priorityStyle.color }}
                                    >
                                      <option value="">NO PRIORITY</option>
                                      <option value="LOW">LOW</option>
                                      <option value="MEDIUM">MEDIUM</option>
                                      <option value="HIGH">HIGH</option>
                                      <option value="CRITICAL">CRITICAL</option>
                                    </select>
                                  </div>

                                  <div className="text-sm text-gray-600">
                                    Due: {new Date(task.due_date!).toLocaleDateString()}
                                  </div>
                                  <div className="text-xs text-gray-500 mt-1">Source: {task.source}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {today.length > 0 && (
                        <div>
                          <h3 className="text-sm font-semibold text-orange-700 mb-3">
                            Due Today ({today.length})
                          </h3>
                          <div className="space-y-3">
                            {today.map(task => {
                              const priorityStyle = getPriorityStyle(task.priority);
                              return (
                                <div key={task.id} className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                                  <div className="flex items-start justify-between mb-2">
                                    <span className="font-medium text-gray-900 flex-1">{task.title}</span>
                                  </div>

                                  {task.project && (
                                    <div className="mb-2 inline-block px-2 py-1 bg-white rounded text-xs font-medium text-gray-700 border border-gray-200">
                                      {task.project.name}
                                    </div>
                                  )}

                                  <div className="flex gap-2 mb-2">
                                    <select
                                      value={task.status}
                                      onChange={(e) => handleTaskStatusUpdate(task.id, e.target.value)}
                                      className={`px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${getStatusBadge(task.status)}`}
                                    >
                                      <option value="OPEN">OPEN</option>
                                      <option value="IN_PROGRESS">IN PROGRESS</option>
                                      <option value="ON_HOLD">ON HOLD</option>
                                      <option value="COMPLETED">COMPLETED</option>
                                    </select>

                                    <select
                                      value={task.priority || ''}
                                      onChange={(e) => handleTaskPriorityUpdate(task.id, e.target.value || null)}
                                      className="px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                      style={{ backgroundColor: priorityStyle.bg, color: priorityStyle.color }}
                                    >
                                      <option value="">NO PRIORITY</option>
                                      <option value="LOW">LOW</option>
                                      <option value="MEDIUM">MEDIUM</option>
                                      <option value="HIGH">HIGH</option>
                                      <option value="CRITICAL">CRITICAL</option>
                                    </select>
                                  </div>

                                  <div className="text-xs text-gray-500 mt-1">Source: {task.source}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {next7Days.length > 0 && (
                        <div>
                          <h3 className="text-sm font-semibold text-gray-700 mb-3">
                            Next 7 Days ({next7Days.length})
                          </h3>
                          <div className="space-y-3">
                            {next7Days.map(task => {
                              const priorityStyle = getPriorityStyle(task.priority);
                              return (
                                <div key={task.id} className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                                  <div className="flex items-start justify-between mb-2">
                                    <span className="font-medium text-gray-900 flex-1">{task.title}</span>
                                  </div>

                                  {task.project && (
                                    <div className="mb-2 inline-block px-2 py-1 bg-white rounded text-xs font-medium text-gray-700 border border-gray-200">
                                      {task.project.name}
                                    </div>
                                  )}

                                  <div className="flex gap-2 mb-2">
                                    <select
                                      value={task.status}
                                      onChange={(e) => handleTaskStatusUpdate(task.id, e.target.value)}
                                      className={`px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${getStatusBadge(task.status)}`}
                                    >
                                      <option value="OPEN">OPEN</option>
                                      <option value="IN_PROGRESS">IN PROGRESS</option>
                                      <option value="ON_HOLD">ON HOLD</option>
                                      <option value="COMPLETED">COMPLETED</option>
                                    </select>

                                    <select
                                      value={task.priority || ''}
                                      onChange={(e) => handleTaskPriorityUpdate(task.id, e.target.value || null)}
                                      className="px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                      style={{ backgroundColor: priorityStyle.bg, color: priorityStyle.color }}
                                    >
                                      <option value="">NO PRIORITY</option>
                                      <option value="LOW">LOW</option>
                                      <option value="MEDIUM">MEDIUM</option>
                                      <option value="HIGH">HIGH</option>
                                      <option value="CRITICAL">CRITICAL</option>
                                    </select>
                                  </div>

                                  <div className="text-sm text-gray-600">
                                    Due: {new Date(task.due_date!).toLocaleDateString()}
                                  </div>
                                  <div className="text-xs text-gray-500 mt-1">Source: {task.source}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {noDueDate.length > 0 && (
                        <div>
                          <h3 className="text-sm font-semibold text-gray-700 mb-3">
                            No Due Date ({noDueDate.length})
                          </h3>
                          <div className="space-y-3">
                            {noDueDate.map(task => {
                              const priorityStyle = getPriorityStyle(task.priority);
                              return (
                                <div key={task.id} className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                                  <div className="flex items-start justify-between mb-2">
                                    <span className="font-medium text-gray-900 flex-1">{task.title}</span>
                                  </div>

                                  {task.project && (
                                    <div className="mb-2 inline-block px-2 py-1 bg-white rounded text-xs font-medium text-gray-700 border border-gray-200">
                                      {task.project.name}
                                    </div>
                                  )}

                                  <div className="flex gap-2 mb-2">
                                    <select
                                      value={task.status}
                                      onChange={(e) => handleTaskStatusUpdate(task.id, e.target.value)}
                                      className={`px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${getStatusBadge(task.status)}`}
                                    >
                                      <option value="OPEN">OPEN</option>
                                      <option value="IN_PROGRESS">IN PROGRESS</option>
                                      <option value="ON_HOLD">ON HOLD</option>
                                      <option value="COMPLETED">COMPLETED</option>
                                    </select>

                                    <select
                                      value={task.priority || ''}
                                      onChange={(e) => handleTaskPriorityUpdate(task.id, e.target.value || null)}
                                      className="px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                      style={{ backgroundColor: priorityStyle.bg, color: priorityStyle.color }}
                                    >
                                      <option value="">NO PRIORITY</option>
                                      <option value="LOW">LOW</option>
                                      <option value="MEDIUM">MEDIUM</option>
                                      <option value="HIGH">HIGH</option>
                                      <option value="CRITICAL">CRITICAL</option>
                                    </select>
                                  </div>

                                  {task.description && (
                                    <div className="text-sm text-gray-600 mt-1">{task.description}</div>
                                  )}
                                  <div className="text-xs text-gray-500 mt-1">Source: {task.source}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                <div className="text-center py-12 text-gray-500">
                  Assign a client to this call to view related tasks
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 text-gray-500">
              Select a call to view related tasks
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
