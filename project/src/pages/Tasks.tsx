import { useState, useEffect, FormEvent, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import { AlertCircle, Plus, X, Trash2, Edit2, ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronRight } from 'lucide-react';

type SortField = 'title' | 'client' | 'project' | 'status' | 'priority' | 'due_date';
type SortDirection = 'asc' | 'desc' | null;

type Task = Database['public']['Tables']['tasks']['Row'];
type Client = Database['public']['Tables']['clients']['Row'];
type Project = Database['public']['Tables']['projects']['Row'];

interface TaskWithDetails extends Task {
  client: Client;
  project: Project | null;
}

interface TasksProps {
  initialTaskId?: string | null;
}

export default function Tasks({ initialTaskId }: TasksProps) {
  const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [clientFilter, setClientFilter] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [dueDateFilter, setDueDateFilter] = useState<string>('');
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [sortField, setSortField] = useState<SortField>('due_date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(50);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (initialTaskId && tasks.length > 0) {
      const task = tasks.find(t => t.id === initialTaskId);
      if (task) {
        setEditingTask(task);
      }
    }
  }, [initialTaskId, tasks]);

  useEffect(() => {
    setCurrentPage(1);
  }, [clientFilter, sourceFilter, statusFilter, dueDateFilter, sortField, sortDirection]);

  const loadData = async () => {
    setLoading(true);

    const [tasksResult, clientsResult, projectsResult] = await Promise.all([
      supabase.from('tasks').select('*').order('due_date', { ascending: true }),
      supabase.from('clients').select('*'),
      supabase.from('projects').select('*'),
    ]);

    if (tasksResult.data && clientsResult.data && projectsResult.data) {
      const clientMap = new Map(clientsResult.data.map(c => [c.id, c]));
      const projectMap = new Map(projectsResult.data.map(p => [p.id, p]));

      const tasksWithDetails: TaskWithDetails[] = tasksResult.data.map(task => ({
        ...task,
        client: clientMap.get(task.client_id)!,
        project: task.project_id ? projectMap.get(task.project_id) || null : null,
      }));

      setTasks(tasksWithDetails);
      setClients(clientsResult.data);
      setProjects(projectsResult.data);
    }

    setLoading(false);
  };

  const handleCreateTask = async (taskData: any) => {
    const { error } = await supabase.from('tasks').insert(taskData);
    if (!error) {
      setShowNewTaskModal(false);
      await loadData();
    }
  };

  const handleUpdateTask = async (taskId: string, taskData: any) => {
    const { error } = await supabase
      .from('tasks')
      .update({
        ...taskData,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId);
    if (!error) {
      setEditingTask(null);
      await loadData();
    }
  };

  const handleDeleteTask = async (taskId: string, taskTitle: string) => {
    if (!confirm(`Are you sure you want to delete "${taskTitle}"?`)) {
      return;
    }
    const { error } = await supabase.from('tasks').delete().eq('id', taskId);
    if (!error) {
      await loadData();
    }
  };

  const handleQuickUpdate = useCallback(async (taskId: string, field: string, value: string) => {
    const { error } = await supabase
      .from('tasks')
      .update({
        [field]: value,
        updated_at: new Date().toISOString(),
      })
      .eq('id', taskId);
    if (!error) {
      await loadData();
    }
  }, []);

  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else if (sortDirection === 'desc') {
        setSortDirection(null);
        setSortField('due_date');
      } else {
        setSortDirection('asc');
      }
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  }, [sortField, sortDirection]);

  const filteredAndSortedTasks = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    let filtered = tasks.filter(task => {
      if (clientFilter && task.client_id !== clientFilter) return false;
      if (sourceFilter && task.source !== sourceFilter) return false;
      if (statusFilter && task.status !== statusFilter) return false;

      if (dueDateFilter && task.due_date) {
        const dueDate = new Date(task.due_date);
        dueDate.setHours(0, 0, 0, 0);
        const diffTime = dueDate.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (dueDateFilter === 'overdue' && diffDays >= 0) return false;
        if (dueDateFilter === 'today' && diffDays !== 0) return false;
        if (dueDateFilter === 'next7' && (diffDays < 0 || diffDays > 7)) return false;
        if (dueDateFilter === 'next30' && (diffDays < 0 || diffDays > 30)) return false;
      } else if (dueDateFilter) {
        return false;
      }

      return true;
    });

    if (sortDirection) {
      filtered = [...filtered].sort((a, b) => {
        let aVal: any;
        let bVal: any;

        switch (sortField) {
          case 'title':
            aVal = a.title.toLowerCase();
            bVal = b.title.toLowerCase();
            break;
          case 'client':
            aVal = a.client.name.toLowerCase();
            bVal = b.client.name.toLowerCase();
            break;
          case 'project':
            aVal = a.project?.name?.toLowerCase() || '';
            bVal = b.project?.name?.toLowerCase() || '';
            break;
          case 'status':
            aVal = a.status;
            bVal = b.status;
            break;
          case 'priority':
            const priorityOrder = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
            aVal = priorityOrder[a.priority as keyof typeof priorityOrder] || 0;
            bVal = priorityOrder[b.priority as keyof typeof priorityOrder] || 0;
            break;
          case 'due_date':
            aVal = a.due_date ? new Date(a.due_date).getTime() : 0;
            bVal = b.due_date ? new Date(b.due_date).getTime() : 0;
            break;
          default:
            return 0;
        }

        if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [tasks, clientFilter, sourceFilter, statusFilter, dueDateFilter, sortField, sortDirection]);

  const isOverdue = (dueDate: string | null) => {
    if (!dueDate) return false;
    return new Date(dueDate) < new Date();
  };

  const getPriorityBadge = (priority: string | null) => {
    if (!priority) return null;
    const styles = {
      LOW: 'bg-gray-100 text-gray-700',
      MEDIUM: 'bg-blue-100 text-blue-700',
      HIGH: 'bg-orange-100 text-orange-700',
      CRITICAL: 'bg-red-100 text-red-700',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[priority as keyof typeof styles]}`}>
        {priority}
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      OPEN: 'bg-blue-100 text-blue-800',
      IN_PROGRESS: 'bg-purple-100 text-purple-800',
      ON_HOLD: 'bg-gray-100 text-gray-800',
      COMPLETED: 'bg-green-100 text-green-800',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status as keyof typeof styles]}`}>
        {status.replace(/_/g, ' ')}
      </span>
    );
  };

  const getSourceBadge = (source: string) => {
    const styles = {
      MANUAL: 'bg-gray-100 text-gray-700',
      ASANA: 'bg-pink-100 text-pink-700',
      HUBSPOT: 'bg-orange-100 text-orange-700',
      GHL: 'bg-green-100 text-green-700',
      SHEETS: 'bg-emerald-100 text-emerald-700',
    };
    return (
      <span className={`px-2 py-1 rounded text-xs font-medium ${styles[source as keyof typeof styles]}`}>
        {source}
      </span>
    );
  };

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;

  const paginatedTasks = useMemo(() => {
    return filteredAndSortedTasks.slice(startIndex, endIndex);
  }, [filteredAndSortedTasks, startIndex, endIndex]);

  const totalPages = Math.ceil(filteredAndSortedTasks.length / itemsPerPage);

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-4 h-4 text-gray-400" />;
    }
    if (sortDirection === 'asc') {
      return <ArrowUp className="w-4 h-4 text-blue-600" />;
    }
    if (sortDirection === 'desc') {
      return <ArrowDown className="w-4 h-4 text-blue-600" />;
    }
    return <ArrowUpDown className="w-4 h-4 text-gray-400" />;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-gray-500">Loading tasks...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Tasks</h1>
          <p className="text-sm sm:text-base text-gray-600 mt-1">All tasks across clients and projects</p>
        </div>
        <button
          onClick={() => setShowNewTaskModal(true)}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="w-5 h-5" />
          <span className="hidden sm:inline">New Task</span>
          <span className="sm:hidden">New</span>
        </button>
      </div>

      <div className="bg-white rounded-lg shadow p-4 sm:p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Client</label>
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Clients</option>
              {clients.map(client => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Source</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Sources</option>
              <option value="MANUAL">Manual</option>
              <option value="ASANA">Asana</option>
              <option value="HUBSPOT">HubSpot</option>
              <option value="GHL">GoHighLevel</option>
              <option value="SHEETS">Google Sheets</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Due Date</label>
            <select
              value={dueDateFilter}
              onChange={(e) => setDueDateFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Dates</option>
              <option value="overdue">Overdue</option>
              <option value="today">Today</option>
              <option value="next7">Next 7 Days</option>
              <option value="next30">Next 30 Days</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-1 sm:flex sm:items-end">
            <button
              onClick={() => {
                setClientFilter('');
                setSourceFilter('');
                setStatusFilter('');
                setDueDateFilter('');
              }}
              className="w-full px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 transition-colors"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <div className="inline-block min-w-full align-middle">
            <div className="overflow-hidden">
              <table className="min-w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('title')}
                    className="flex items-center gap-2 hover:text-gray-700 transition-colors"
                  >
                    Task
                    <SortIcon field="title" />
                  </button>
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('client')}
                    className="flex items-center gap-2 hover:text-gray-700 transition-colors"
                  >
                    Client
                    <SortIcon field="client" />
                  </button>
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('project')}
                    className="flex items-center gap-2 hover:text-gray-700 transition-colors"
                  >
                    Project
                    <SortIcon field="project" />
                  </button>
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Source
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('status')}
                    className="flex items-center gap-2 hover:text-gray-700 transition-colors"
                  >
                    Status
                    <SortIcon field="status" />
                  </button>
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('priority')}
                    className="flex items-center gap-2 hover:text-gray-700 transition-colors"
                  >
                    Priority
                    <SortIcon field="priority" />
                  </button>
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <button
                    onClick={() => handleSort('due_date')}
                    className="flex items-center gap-2 hover:text-gray-700 transition-colors"
                  >
                    Due Date
                    <SortIcon field="due_date" />
                  </button>
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedTasks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                    No tasks found
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((task) => (
                  <tr
                    key={task.id}
                    onClick={() => setEditingTask(task)}
                    className="hover:bg-gray-50 transition-colors cursor-pointer"
                  >
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900">{task.title}</div>
                      {task.description && (
                        <div className="text-sm text-gray-500 truncate max-w-md">{task.description}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="font-medium text-gray-900">{task.client.name}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {task.project?.name || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={task.source}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleQuickUpdate(task.id, 'source', e.target.value);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-1 rounded text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer bg-gray-100 text-gray-700"
                        style={{
                          backgroundColor: task.source === 'MANUAL' ? '#f3f4f6' :
                                          task.source === 'ASANA' ? '#fce7f3' :
                                          task.source === 'HUBSPOT' ? '#fed7aa' :
                                          task.source === 'GHL' ? '#d1fae5' : '#d1fae5',
                          color: task.source === 'MANUAL' ? '#374151' :
                                task.source === 'ASANA' ? '#be185d' :
                                task.source === 'HUBSPOT' ? '#c2410c' :
                                task.source === 'GHL' ? '#047857' : '#047857'
                        }}
                      >
                        <option value="MANUAL">MANUAL</option>
                        <option value="ASANA">ASANA</option>
                        <option value="HUBSPOT">HUBSPOT</option>
                        <option value="GHL">GHL</option>
                        <option value="SHEETS">SHEETS</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={task.status}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleQuickUpdate(task.id, 'status', e.target.value);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-1 rounded-full text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        style={{
                          backgroundColor: task.status === 'OPEN' ? '#dbeafe' :
                                          task.status === 'IN_PROGRESS' ? '#e9d5ff' :
                                          task.status === 'ON_HOLD' ? '#f3f4f6' : '#dcfce7',
                          color: task.status === 'OPEN' ? '#1e40af' :
                                task.status === 'IN_PROGRESS' ? '#6b21a8' :
                                task.status === 'ON_HOLD' ? '#1f2937' : '#166534'
                        }}
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="IN_PROGRESS">IN PROGRESS</option>
                        <option value="ON_HOLD">ON HOLD</option>
                        <option value="COMPLETED">COMPLETED</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={task.priority}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleQuickUpdate(task.id, 'priority', e.target.value);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-1 rounded-full text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        style={{
                          backgroundColor: task.priority === 'HIGH' ? '#fee2e2' :
                                          task.priority === 'MEDIUM' ? '#fef3c7' : '#dbeafe',
                          color: task.priority === 'HIGH' ? '#991b1b' :
                                task.priority === 'MEDIUM' ? '#92400e' : '#1e40af'
                        }}
                      >
                        <option value="LOW">LOW</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="HIGH">HIGH</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {task.due_date ? (
                        <div className="flex items-center gap-2">
                          {isOverdue(task.due_date) && (
                            <AlertCircle className="w-4 h-4 text-red-500" />
                          )}
                          <span className={isOverdue(task.due_date) ? 'text-red-700 font-medium' : 'text-gray-900'}>
                            {new Date(task.due_date).toLocaleDateString()}
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingTask(task);
                          }}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="Edit task"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTask(task.id, task.title);
                          }}
                          className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Delete task"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
            </div>
          </div>
        </div>

        {filteredAndSortedTasks.length > 0 && (
          <div className="px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm text-gray-700">
              Showing <span className="font-medium">{startIndex + 1}</span> to{' '}
              <span className="font-medium">{Math.min(endIndex, filteredAndSortedTasks.length)}</span> of{' '}
              <span className="font-medium">{filteredAndSortedTasks.length}</span> tasks
            </div>
            <div className="flex items-center gap-2">
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-3 py-1 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={25}>25 per page</option>
                <option value={50}>50 per page</option>
                <option value={100}>100 per page</option>
                <option value={200}>200 per page</option>
              </select>
              <div className="flex gap-1">
                <button
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 border border-gray-300 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="px-3 py-1 text-sm text-gray-700">
                  Page {currentPage} of {totalPages}
                </div>
                <button
                  onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1 border border-gray-300 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {showNewTaskModal && (
        <TaskModal
          onClose={() => setShowNewTaskModal(false)}
          onSave={handleCreateTask}
          clients={clients}
          projects={projects}
        />
      )}

      {editingTask && (
        <TaskModal
          task={editingTask}
          onClose={() => setEditingTask(null)}
          onSave={(data) => handleUpdateTask(editingTask.id, data)}
          clients={clients}
          projects={projects}
        />
      )}
    </div>
  );
}

function TaskModal({
  task,
  onClose,
  onSave,
  clients,
  projects,
}: {
  task?: Task;
  onClose: () => void;
  onSave: (data: any) => void;
  clients: Client[];
  projects: Project[];
}) {
  const [formData, setFormData] = useState({
    client_id: task?.client_id || '',
    project_id: task?.project_id || '',
    title: task?.title || '',
    description: task?.description || '',
    status: task?.status || 'OPEN',
    priority: task?.priority || 'MEDIUM',
    source: task?.source || 'MANUAL',
    due_date: task?.due_date ? new Date(task.due_date).toISOString().split('T')[0] : '',
  });

  const clientProjects = projects.filter(p => p.client_id === formData.client_id);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      ...formData,
      project_id: formData.project_id || null,
      due_date: formData.due_date || null,
      priority: formData.priority || null,
    });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-semibold text-gray-900">{task ? 'Edit Task' : 'New Task'}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Task Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Complete homepage redesign"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Task details..."
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Client <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={formData.client_id}
                onChange={(e) => setFormData({ ...formData, client_id: e.target.value, project_id: '' })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select a client</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Project</label>
              <select
                value={formData.project_id}
                onChange={(e) => setFormData({ ...formData, project_id: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={!formData.client_id}
              >
                <option value="">No project</option>
                {clientProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Source</label>
              <select
                value={formData.source}
                onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={!!task}
              >
                <option value="MANUAL">Manual</option>
                <option value="ASANA">Asana</option>
                <option value="HUBSPOT">HubSpot</option>
                <option value="GHL">GoHighLevel</option>
                <option value="SHEETS">Google Sheets</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
            <input
              type="date"
              value={formData.due_date}
              onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              {task ? 'Update Task' : 'Create Task'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
