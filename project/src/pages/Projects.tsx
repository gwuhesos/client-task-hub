import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import { HealthBadge } from '../components/HealthBadge';
import { Folder, Plus, TrendingUp, TrendingDown, Minus, X, Edit2, CheckSquare, Calendar, Video, AlertCircle, LayoutGrid, List, Rows3, Search, SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react';

type ViewMode = 'list' | 'grid' | 'compact';

type Task = Database['public']['Tables']['tasks']['Row'];
type Call = Database['public']['Tables']['calls']['Row'];

type Project = Database['public']['Tables']['projects']['Row'] & {
  clients: { name: string } | null;
  tasks?: Task[];
  calls?: Call[];
};

type Client = Database['public']['Tables']['clients']['Row'];

interface ProjectsProps {
  onProjectSelect?: (projectId: string) => void;
}

interface ProjectFormData {
  name: string;
  description: string;
  client_id: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'ON_HOLD' | 'WAITING_ON_CLIENT' | 'COMPLETED';
}

export function Projects({ onProjectSelect }: ProjectsProps = {}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    return (localStorage.getItem('projectsViewMode') as ViewMode) || 'list';
  });
  const [formData, setFormData] = useState<ProjectFormData>({
    name: '',
    description: '',
    client_id: '',
    status: 'OPEN',
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [filterHealth, setFilterHealth] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterClient, setFilterClient] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('created_desc');
  const [showFilters, setShowFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  function handleViewModeChange(mode: ViewMode) {
    setViewMode(mode);
    localStorage.setItem('projectsViewMode', mode);
  }

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterHealth, filterStatus, filterClient, sortBy]);

  async function fetchData() {
    try {
      const [projectsResult, clientsResult, tasksResult, callsResult] = await Promise.all([
        supabase
          .from('projects')
          .select('*, clients(name)')
          .order('created_at', { ascending: false }),
        supabase.from('clients').select('*').order('name'),
        supabase.from('tasks').select('*').order('due_date', { ascending: true }),
        supabase
          .from('calls')
          .select('*')
          .gte('start_time', new Date().toISOString())
          .order('start_time', { ascending: true }),
      ]);

      if (projectsResult.error) throw projectsResult.error;
      if (clientsResult.error) throw clientsResult.error;

      const tasksByProject = new Map();
      (tasksResult.data || []).forEach(task => {
        if (task.project_id) {
          if (!tasksByProject.has(task.project_id)) {
            tasksByProject.set(task.project_id, []);
          }
          tasksByProject.get(task.project_id).push(task);
        }
      });

      const callsByProject = new Map();
      (callsResult.data || []).forEach(call => {
        if (call.project_id) {
          if (!callsByProject.has(call.project_id)) {
            callsByProject.set(call.project_id, []);
          }
          const calls = callsByProject.get(call.project_id);
          if (calls.length < 3) {
            calls.push(call);
          }
        }
      });

      const projectsWithDetails = (projectsResult.data || []).map(project => ({
        ...project,
        tasks: tasksByProject.get(project.id) || [],
        calls: callsByProject.get(project.id) || [],
      }));

      setProjects(projectsWithDetails);
      setClients(clientsResult.data || []);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  }

  function openCreateModal() {
    setEditingProject(null);
    setFormData({
      name: '',
      description: '',
      client_id: '',
      status: 'OPEN',
    });
    setShowModal(true);
  }

  function openEditModal(project: Project, e: React.MouseEvent) {
    e.stopPropagation();
    setEditingProject(project);
    setFormData({
      name: project.name,
      description: project.description || '',
      client_id: project.client_id || '',
      status: project.status,
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    try {
      if (editingProject) {
        const { error } = await supabase
          .from('projects')
          .update({
            name: formData.name,
            description: formData.description || null,
            client_id: formData.client_id || null,
            status: formData.status,
          })
          .eq('id', editingProject.id);

        if (error) throw error;
      } else {
        const { error } = await supabase.from('projects').insert({
          name: formData.name,
          description: formData.description || null,
          client_id: formData.client_id || null,
          status: formData.status,
        });

        if (error) throw error;
      }

      setShowModal(false);
      fetchData();
    } catch (error) {
      console.error('Error saving project:', error);
      alert('Failed to save project');
    }
  }

  async function handleQuickUpdate(projectId: string, field: string, value: string | null) {
    try {
      const { error } = await supabase
        .from('projects')
        .update({ [field]: value })
        .eq('id', projectId);

      if (error) throw error;
      await fetchData();
    } catch (error) {
      console.error('Error updating project:', error);
      alert('Failed to update project');
    }
  }

  function getDisplayHealthStatus(project: Project) {
    return project.manual_health_status || project.system_health_status;
  }

  function getSentimentTrend(project: Project) {
    if (!project.avoma_metrics) return null;
    const metrics = project.avoma_metrics as any;
    return metrics.sentimentTrend;
  }

  function getTaskStats(tasks: Task[]) {
    const total = tasks.length;
    const completed = tasks.filter(t => t.status === 'COMPLETED').length;
    const inProgress = tasks.filter(t => t.status === 'IN_PROGRESS').length;
    const todo = tasks.filter(t => t.status === 'TODO').length;
    const overdue = tasks.filter(t =>
      t.due_date &&
      new Date(t.due_date) < new Date() &&
      t.status !== 'COMPLETED'
    ).length;

    return { total, completed, inProgress, todo, overdue };
  }

  function formatDate(dateString: string) {
    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays === -1) return 'Yesterday';
    if (diffDays < 0) return `${Math.abs(diffDays)} days ago`;
    if (diffDays <= 7) return `In ${diffDays} days`;

    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  const filteredAndSortedProjects = () => {
    let filtered = [...projects];

    if (searchTerm) {
      filtered = filtered.filter(p =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.clients?.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (filterHealth !== 'all') {
      filtered = filtered.filter(p => {
        const health = getDisplayHealthStatus(p);
        return health === filterHealth;
      });
    }

    if (filterStatus !== 'all') {
      filtered = filtered.filter(p => p.status === filterStatus);
    }

    if (filterClient !== 'all') {
      filtered = filtered.filter(p => p.client_id === filterClient);
    }

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'name_desc':
          return b.name.localeCompare(a.name);
        case 'health_best':
          const healthOrder = { green: 0, yellow: 1, red: 2, null: 3 };
          const aHealth = getDisplayHealthStatus(a) || 'null';
          const bHealth = getDisplayHealthStatus(b) || 'null';
          return healthOrder[aHealth as keyof typeof healthOrder] - healthOrder[bHealth as keyof typeof healthOrder];
        case 'health_worst':
          const healthOrderRev = { red: 0, yellow: 1, green: 2, null: 3 };
          const aHealthRev = getDisplayHealthStatus(a) || 'null';
          const bHealthRev = getDisplayHealthStatus(b) || 'null';
          return healthOrderRev[aHealthRev as keyof typeof healthOrderRev] - healthOrderRev[bHealthRev as keyof typeof healthOrderRev];
        case 'overdue':
          const aOverdue = a.tasks ? getTaskStats(a.tasks).overdue : 0;
          const bOverdue = b.tasks ? getTaskStats(b.tasks).overdue : 0;
          return bOverdue - aOverdue;
        case 'calls':
          const aCalls = a.calls?.length || 0;
          const bCalls = b.calls?.length || 0;
          return bCalls - aCalls;
        case 'created_desc':
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        case 'created_asc':
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        default:
          return 0;
      }
    });

    return filtered;
  };

  const allFilteredProjects = filteredAndSortedProjects();
  const totalPages = Math.ceil(allFilteredProjects.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedProjects = allFilteredProjects.slice(startIndex, endIndex);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value);
    setCurrentPage(1);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading projects...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Projects</h1>
          <p className="mt-1 text-sm text-gray-500">
            Track project health and Avoma insights
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center bg-gray-100 rounded-lg p-1">
            <button
              onClick={() => handleViewModeChange('list')}
              className={`p-2 rounded transition-colors ${
                viewMode === 'list'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
              title="List view"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleViewModeChange('grid')}
              className={`p-2 rounded transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
              title="Grid view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleViewModeChange('compact')}
              className={`p-2 rounded transition-colors ${
                viewMode === 'compact'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
              title="Compact view"
            >
              <Rows3 className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">New Project</span>
            <span className="sm:hidden">New</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search projects..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-2 px-4 py-2 border rounded-lg transition-colors ${
              showFilters
                ? 'bg-blue-50 border-blue-300 text-blue-700'
                : 'border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filters
          </button>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-gray-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Health Status
              </label>
              <select
                value={filterHealth}
                onChange={(e) => setFilterHealth(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Statuses</option>
                <option value="green">Green</option>
                <option value="yellow">Yellow</option>
                <option value="red">Red</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Project Status
              </label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Statuses</option>
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="WAITING_ON_CLIENT">Waiting on Client</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Client
              </label>
              <select
                value={filterClient}
                onChange={(e) => setFilterClient(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Clients</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Sort By
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="created_desc">Newest First</option>
                <option value="created_asc">Oldest First</option>
                <option value="name_asc">Name (A-Z)</option>
                <option value="name_desc">Name (Z-A)</option>
                <option value="health_best">Best Health First</option>
                <option value="health_worst">Worst Health First</option>
                <option value="overdue">Most Overdue Tasks</option>
                <option value="calls">Most Upcoming Calls</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {allFilteredProjects.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm text-gray-600">
              Showing {startIndex + 1}-{Math.min(endIndex, allFilteredProjects.length)} of {allFilteredProjects.length} projects
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-600">Show:</label>
              <select
                value={itemsPerPage}
                onChange={(e) => handleItemsPerPageChange(Number(e.target.value))}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>
        </div>
      )}

      <div className={
        viewMode === 'grid'
          ? 'grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4'
          : 'grid grid-cols-1 gap-4'
      }>
        {paginatedProjects.map((project) => {
          const healthStatus = getDisplayHealthStatus(project);
          const isOverridden = !!project.manual_health_status;
          const sentimentTrend = getSentimentTrend(project);
          const taskStats = project.tasks ? getTaskStats(project.tasks) : null;

          if (viewMode === 'compact') {
            return (
              <div
                key={project.id}
                onClick={() => onProjectSelect?.(project.id)}
                className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow cursor-pointer"
              >
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-blue-50 rounded-lg">
                    <Folder className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-base font-semibold text-gray-900 truncate">
                        {project.name}
                      </h3>
                      <select
                        value={project.manual_health_status || ''}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleQuickUpdate(project.id, 'manual_health_status', e.target.value || null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-0.5 rounded-full text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        style={{
                          backgroundColor: healthStatus === 'green' ? '#dcfce7' :
                                          healthStatus === 'yellow' ? '#fef3c7' :
                                          healthStatus === 'red' ? '#fee2e2' : '#f3f4f6',
                          color: healthStatus === 'green' ? '#166534' :
                                healthStatus === 'yellow' ? '#92400e' :
                                healthStatus === 'red' ? '#991b1b' : '#6b7280'
                        }}
                      >
                        <option value="">Auto</option>
                        <option value="green">Green</option>
                        <option value="yellow">Yellow</option>
                        <option value="red">Red</option>
                      </select>
                    </div>
                    <select
                      value={project.client_id || ''}
                      onChange={(e) => {
                        e.stopPropagation();
                        handleQuickUpdate(project.id, 'client_id', e.target.value || null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs text-gray-700 bg-gray-50 px-2 py-0.5 rounded border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="">No client</option>
                      {clients.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-3">
                    <select
                      value={project.status}
                      onChange={(e) => {
                        e.stopPropagation();
                        handleQuickUpdate(project.id, 'status', e.target.value);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-800 border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="OPEN">Open</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="ON_HOLD">On Hold</option>
                      <option value="WAITING_ON_CLIENT">Waiting</option>
                      <option value="COMPLETED">Done</option>
                    </select>
                    {taskStats && (
                      <div className="flex items-center gap-2 text-sm">
                        {taskStats.overdue > 0 && (
                          <span className="text-red-600 font-medium">{taskStats.overdue} overdue</span>
                        )}
                        <span className="text-gray-600">{taskStats.completed}/{taskStats.total} tasks</span>
                      </div>
                    )}
                    {project.calls && project.calls.length > 0 && (
                      <span className="text-gray-600 flex items-center gap-1">
                        <Video className="w-4 h-4" />
                        {project.calls.length}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={(e) => openEditModal(project, e)}
                    className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                    title="Edit project"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={project.id}
              onClick={() => onProjectSelect?.(project.id)}
              className="bg-white rounded-lg border border-gray-200 p-5 hover:shadow-md transition-shadow cursor-pointer"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-blue-50 rounded-lg flex-shrink-0">
                  <Folder className="w-6 h-6 text-blue-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1">
                        <h3 className="text-lg font-semibold text-gray-900">
                          {project.name}
                        </h3>
                        <select
                          value={project.manual_health_status || ''}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleQuickUpdate(project.id, 'manual_health_status', e.target.value || null);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="px-2 py-0.5 rounded-full text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                          style={{
                            backgroundColor: healthStatus === 'green' ? '#dcfce7' :
                                            healthStatus === 'yellow' ? '#fef3c7' :
                                            healthStatus === 'red' ? '#fee2e2' : '#f3f4f6',
                            color: healthStatus === 'green' ? '#166534' :
                                  healthStatus === 'yellow' ? '#92400e' :
                                  healthStatus === 'red' ? '#991b1b' : '#6b7280'
                          }}
                        >
                          <option value="">Auto</option>
                          <option value="green">Green</option>
                          <option value="yellow">Yellow</option>
                          <option value="red">Red</option>
                        </select>
                        {sentimentTrend && (
                          <span className="inline-flex items-center gap-1 text-xs text-gray-600">
                            {sentimentTrend === 'improving' && <TrendingUp className="w-3.5 h-3.5 text-green-600" />}
                            {sentimentTrend === 'declining' && <TrendingDown className="w-3.5 h-3.5 text-red-600" />}
                            {sentimentTrend === 'stable' && <Minus className="w-3.5 h-3.5 text-gray-600" />}
                            {sentimentTrend}
                          </span>
                        )}
                      </div>
                      <select
                        value={project.client_id || ''}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleQuickUpdate(project.id, 'client_id', e.target.value || null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="text-sm text-gray-700 bg-gray-50 px-2 py-1 rounded border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                      >
                        <option value="">No client</option>
                        {clients.map((client) => (
                          <option key={client.id} value={client.id}>
                            {client.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      onClick={(e) => openEditModal(project, e)}
                      className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
                      title="Edit project"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </div>

                  {project.description && (
                    <p className="mt-2 text-sm text-gray-700 line-clamp-2">
                      {project.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 mt-3">
                    <select
                      value={project.status}
                      onChange={(e) => {
                        e.stopPropagation();
                        handleQuickUpdate(project.id, 'status', e.target.value);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800 border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="OPEN">Open</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="ON_HOLD">On Hold</option>
                      <option value="WAITING_ON_CLIENT">Waiting on Client</option>
                      <option value="COMPLETED">Completed</option>
                    </select>
                    {project.system_health_score !== null && (
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <span className="font-medium">Score:</span>
                        <span className="font-semibold">{project.system_health_score}/100</span>
                      </div>
                    )}
                  </div>

                  {project.avoma_metrics && (project.avoma_metrics as any).riskFlags?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {(project.avoma_metrics as any).riskFlags?.slice(0, 2).map((flag: string, idx: number) => (
                        <span
                          key={idx}
                          className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-red-50 text-red-700 border border-red-200"
                        >
                          {flag}
                        </span>
                      ))}
                      {(project.avoma_metrics as any).riskFlags?.length > 2 && (
                        <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-gray-50 text-gray-700">
                          +{(project.avoma_metrics as any).riskFlags.length - 2} more
                        </span>
                      )}
                    </div>
                  )}

                  {(project.tasks || project.calls) && (project.tasks!.length > 0 || project.calls!.length > 0) && (
                    <div className="mt-4 pt-4 border-t border-gray-200">
                      <div className={viewMode === 'grid' ? 'space-y-4' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
                        {project.tasks && project.tasks.length > 0 && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                              <CheckSquare className="w-4 h-4" />
                              Tasks
                            </div>
                            {(() => {
                              const stats = getTaskStats(project.tasks);
                              return (
                                <div className="space-y-1.5 text-sm">
                                  <div className="flex items-center justify-between">
                                    <span className="text-gray-600">Total:</span>
                                    <span className="font-medium">{stats.total}</span>
                                  </div>
                                  {stats.overdue > 0 && (
                                    <div className="flex items-center justify-between text-red-600">
                                      <span className="flex items-center gap-1">
                                        <AlertCircle className="w-3 h-3" />
                                        Overdue:
                                      </span>
                                      <span className="font-medium">{stats.overdue}</span>
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between">
                                    <span className="text-gray-600">In Progress:</span>
                                    <span className="font-medium">{stats.inProgress}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-green-600">
                                    <span>Completed:</span>
                                    <span className="font-medium">{stats.completed}</span>
                                  </div>
                                  {project.tasks.some(t => t.due_date && t.status !== 'COMPLETED') && (
                                    <div className="pt-2 mt-2 border-t border-gray-100">
                                      <div className="text-xs text-gray-500 mb-1">Next Due:</div>
                                      {project.tasks
                                        .filter(t => t.due_date && t.status !== 'COMPLETED')
                                        .slice(0, 2)
                                        .map((task, idx) => (
                                          <div key={idx} className="flex items-center justify-between text-xs gap-2">
                                            <span className="text-gray-700 truncate">{task.title}</span>
                                            <span className={`font-medium flex-shrink-0 ${
                                              new Date(task.due_date!) < new Date()
                                                ? 'text-red-600'
                                                : 'text-gray-600'
                                            }`}>
                                              {formatDate(task.due_date!)}
                                            </span>
                                          </div>
                                        ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        )}

                        {project.calls && project.calls.length > 0 && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                              <Video className="w-4 h-4" />
                              Upcoming Calls
                            </div>
                            <div className="space-y-2">
                              {project.calls.slice(0, viewMode === 'grid' ? 2 : 3).map((call, idx) => (
                                <div key={idx} className="flex items-start gap-2 text-sm bg-blue-50 p-2 rounded">
                                  <Calendar className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <div className="font-medium text-gray-900 truncate">
                                      {call.title || 'Untitled Call'}
                                    </div>
                                    <div className="text-xs text-gray-600 mt-0.5">
                                      {formatDate(call.start_time)}
                                      {call.start_time && (
                                        <span className="ml-1">
                                          at {new Date(call.start_time).toLocaleTimeString('en-US', {
                                            hour: 'numeric',
                                            minute: '2-digit',
                                            hour12: true
                                          })}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {allFilteredProjects.length === 0 && (
          <div className="text-center py-12">
            <Folder className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-sm font-medium text-gray-900 mb-1">
              {projects.length === 0 ? 'No projects' : 'No matching projects'}
            </h3>
            <p className="text-sm text-gray-500">
              {projects.length === 0
                ? 'Get started by creating a new project.'
                : 'Try adjusting your filters or search terms.'}
            </p>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center justify-center gap-2">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="p-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title="Previous page"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                if (
                  page === 1 ||
                  page === totalPages ||
                  (page >= currentPage - 1 && page <= currentPage + 1)
                ) {
                  return (
                    <button
                      key={page}
                      onClick={() => handlePageChange(page)}
                      className={`min-w-[40px] px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        page === currentPage
                          ? 'bg-blue-600 text-white'
                          : 'text-gray-700 hover:bg-gray-50 border border-gray-300'
                      }`}
                    >
                      {page}
                    </button>
                  );
                }
                if (page === currentPage - 2 || page === currentPage + 2) {
                  return (
                    <span key={page} className="px-2 text-gray-400">
                      ...
                    </span>
                  );
                }
                return null;
              })}
            </div>

            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              title="Next page"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900">
                {editingProject ? 'Edit Project' : 'New Project'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Project Name
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter project name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter project description"
                  rows={3}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Client
                </label>
                <select
                  value={formData.client_id}
                  onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a client</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name} {client.internal_code ? `(${client.internal_code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="ON_HOLD">On Hold</option>
                  <option value="WAITING_ON_CLIENT">Waiting on Client</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  {editingProject ? 'Save Changes' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
