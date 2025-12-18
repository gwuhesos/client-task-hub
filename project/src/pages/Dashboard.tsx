import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import { AlertCircle, CheckCircle2, Calendar, Clock, Users, Video, Search, ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, TrendingDown, ChevronDown, ChevronUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { HealthBadge } from '../components/HealthBadge';

type Project = Database['public']['Tables']['projects']['Row'];
type Client = Database['public']['Tables']['clients']['Row'];
type Task = Database['public']['Tables']['tasks']['Row'];
type Call = Database['public']['Tables']['calls']['Row'];

interface ProjectWithDetails extends Project {
  client: Client;
  openTasksCount: number;
  overdueTasksCount: number;
  nextCall: Call | null;
}

interface CallWithClient extends Call {
  client: Client | null;
}

interface DashboardProps {
  onNavigateToCall?: (callId: string) => void;
  onNavigateToProject?: (projectId: string) => void;
  onNavigateToTask?: (taskId: string) => void;
}

interface UrgentActionItem {
  id: string;
  type: 'task' | 'project' | 'call';
  urgency: 'critical' | 'high' | 'medium';
  title: string;
  description: string;
  dueDate?: string;
  projectName?: string;
  clientName?: string;
  actionRequired: string;
}

interface TaskWithDetails extends Task {
  client: Client;
  project: Project | null;
}

export default function Dashboard({ onNavigateToCall, onNavigateToProject, onNavigateToTask }: DashboardProps) {
  const [projects, setProjects] = useState<ProjectWithDetails[]>([]);
  const [upcomingCalls, setUpcomingCalls] = useState<CallWithClient[]>([]);
  const [urgentItems, setUrgentItems] = useState<UrgentActionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [healthFilter, setHealthFilter] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [clients, setClients] = useState<Client[]>([]);
  const [sortColumn, setSortColumn] = useState<string>('updated_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [urgentItemsExpanded, setUrgentItemsExpanded] = useState(true);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [projectTasks, setProjectTasks] = useState<Map<string, TaskWithDetails[]>>(new Map());
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, healthFilter, clientFilter, searchQuery]);

  const loadData = async () => {
    setLoading(true);

    const [projectsResult, clientsResult, tasksResult, callsResult] = await Promise.all([
      supabase.from('projects').select('*').order('updated_at', { ascending: false }),
      supabase.from('clients').select('*').order('name'),
      supabase.from('tasks').select('*'),
      supabase.from('calls').select('*').gte('start_time', new Date().toISOString()),
    ]);

    if (projectsResult.data && clientsResult.data && tasksResult.data && callsResult.data) {
      const clientMap = new Map(clientsResult.data.map(c => [c.id, c]));
      const projectMap = new Map(projectsResult.data.map(p => [p.id, p]));
      const tasks = tasksResult.data;
      const calls = callsResult.data;

      const tasksByProject = new Map<string, TaskWithDetails[]>();

      const projectsWithDetails: ProjectWithDetails[] = projectsResult.data.map(project => {
        const projectTasksData = tasks.filter(t => t.project_id === project.id);
        const openTasks = projectTasksData.filter(t => t.status !== 'COMPLETED');
        const overdueTasks = openTasks.filter(t =>
          t.due_date && new Date(t.due_date) < new Date()
        );

        const tasksWithDetails: TaskWithDetails[] = projectTasksData.map(task => ({
          ...task,
          client: clientMap.get(task.client_id)!,
          project: projectMap.get(task.project_id) || null,
        }));
        tasksByProject.set(project.id, tasksWithDetails);

        const projectCalls = calls
          .filter(c => c.project_id === project.id || c.client_id === project.client_id)
          .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

        return {
          ...project,
          client: clientMap.get(project.client_id)!,
          openTasksCount: openTasks.length,
          overdueTasksCount: overdueTasks.length,
          nextCall: projectCalls[0] || null,
        };
      });

      setProjectTasks(tasksByProject);

      const callsWithClients: CallWithClient[] = calls
        .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
        .slice(0, 5)
        .map(call => ({
          ...call,
          client: call.client_id ? clientMap.get(call.client_id) || null : null,
        }));

      const urgentActionItems = generateUrgentActionItems(
        tasks,
        projectsResult.data,
        calls,
        clientMap,
        projectMap
      );

      setProjects(projectsWithDetails);
      setUpcomingCalls(callsWithClients);
      setClients(clientsResult.data);
      setUrgentItems(urgentActionItems);
    }

    setLoading(false);
  };

  const generateUrgentActionItems = (
    tasks: Task[],
    projects: Project[],
    calls: Call[],
    clientMap: Map<string, Client>,
    projectMap: Map<string, Project>
  ): UrgentActionItem[] => {
    const items: UrgentActionItem[] = [];
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    tasks.forEach(task => {
      if (task.status === 'COMPLETED') return;

      const project = task.project_id ? projectMap.get(task.project_id) : null;
      const client = project?.client_id ? clientMap.get(project.client_id) : null;

      if (task.due_date) {
        const dueDate = new Date(task.due_date);
        const isOverdue = dueDate < now;
        const isDueSoon = dueDate <= threeDaysFromNow && dueDate >= now;

        if (isOverdue) {
          const daysPastDue = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
          items.push({
            id: `task-${task.id}`,
            type: 'task',
            urgency: daysPastDue > 7 ? 'critical' : daysPastDue > 3 ? 'high' : 'medium',
            title: task.title,
            description: task.description || '',
            dueDate: task.due_date,
            projectName: project?.name,
            clientName: client?.name,
            actionRequired: `Overdue by ${daysPastDue} day${daysPastDue !== 1 ? 's' : ''}`,
          });
        } else if (isDueSoon) {
          const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          items.push({
            id: `task-${task.id}`,
            type: 'task',
            urgency: daysUntilDue === 0 ? 'high' : 'medium',
            title: task.title,
            description: task.description || '',
            dueDate: task.due_date,
            projectName: project?.name,
            clientName: client?.name,
            actionRequired: daysUntilDue === 0 ? 'Due today' : `Due in ${daysUntilDue} day${daysUntilDue !== 1 ? 's' : ''}`,
          });
        }
      }
    });

    projects.forEach(project => {
      const displayHealth = project.manual_health_status || project.system_health_status;
      if (displayHealth === 'red' && project.status !== 'COMPLETED') {
        const client = project.client_id ? clientMap.get(project.client_id) : null;
        items.push({
          id: `project-${project.id}`,
          type: 'project',
          urgency: 'high',
          title: project.name,
          description: project.description || '',
          projectName: project.name,
          clientName: client?.name,
          actionRequired: 'Critical health status - needs attention',
        });
      }
    });

    calls.forEach(call => {
      const callDate = new Date(call.start_time);
      const isToday = callDate.toDateString() === now.toDateString();
      const isTomorrow = callDate.toDateString() === tomorrow.toDateString();
      const isWithinThreeDays = callDate <= threeDaysFromNow;

      if (isToday || isTomorrow) {
        const client = call.client_id ? clientMap.get(call.client_id) : null;
        const project = call.project_id ? projectMap.get(call.project_id) : null;
        items.push({
          id: `call-${call.id}`,
          type: 'call',
          urgency: isToday ? 'high' : 'medium',
          title: call.title || 'Untitled Call',
          description: '',
          dueDate: call.start_time,
          projectName: project?.name,
          clientName: client?.name,
          actionRequired: isToday ? 'Call scheduled today' : 'Call scheduled tomorrow',
        });
      } else if (isWithinThreeDays && !call.avoma_meeting_id) {
        const client = call.client_id ? clientMap.get(call.client_id) : null;
        const project = call.project_id ? projectMap.get(call.project_id) : null;
        items.push({
          id: `call-prep-${call.id}`,
          type: 'call',
          urgency: 'medium',
          title: call.title || 'Untitled Call',
          description: 'No meeting notes or preparation',
          dueDate: call.start_time,
          projectName: project?.name,
          clientName: client?.name,
          actionRequired: 'Requires preparation',
        });
      }
    });

    return items.sort((a, b) => {
      const urgencyOrder = { critical: 0, high: 1, medium: 2 };
      if (urgencyOrder[a.urgency] !== urgencyOrder[b.urgency]) {
        return urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
      }
      if (a.dueDate && b.dueDate) {
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      }
      return 0;
    }).slice(0, 8);
  };

  const handleStatusUpdate = async (projectId: string, newStatus: string) => {
    const { error } = await supabase
      .from('projects')
      .update({
        status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', projectId);

    if (!error) {
      await loadData();
    }
  };

  const toggleProjectExpansion = useCallback((projectId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    const newExpanded = new Set(expandedProjects);
    if (newExpanded.has(projectId)) {
      newExpanded.delete(projectId);
    } else {
      newExpanded.add(projectId);
    }
    setExpandedProjects(newExpanded);
  }, [expandedProjects]);

  const handleSort = useCallback((column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  }, [sortColumn, sortDirection]);

  const getSortIcon = useCallback((column: string) => {
    if (sortColumn !== column) {
      return <ArrowUpDown className="w-4 h-4 text-gray-400" />;
    }
    return sortDirection === 'asc'
      ? <ArrowUp className="w-4 h-4 text-blue-600" />
      : <ArrowDown className="w-4 h-4 text-blue-600" />;
  }, [sortColumn, sortDirection]);

  const getDisplayHealthStatus = useCallback((project: Project) => {
    return project.manual_health_status || project.system_health_status;
  }, []);

  const filteredProjects = useMemo(() => {
    return projects
      .filter(project => {
        if (statusFilter && project.status !== statusFilter) return false;
        if (healthFilter) {
          const displayHealth = getDisplayHealthStatus(project);
          if (!displayHealth || displayHealth !== healthFilter) return false;
        }
        if (clientFilter && project.client_id !== clientFilter) return false;
        if (searchQuery) {
          const query = searchQuery.toLowerCase();
          const matchesProject = project.name.toLowerCase().includes(query) ||
                                project.description?.toLowerCase().includes(query);
          const matchesClient = project.client.name.toLowerCase().includes(query) ||
                               project.client.internal_code?.toLowerCase().includes(query);
          if (!matchesProject && !matchesClient) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let aValue: any;
        let bValue: any;

        switch (sortColumn) {
          case 'client':
            aValue = a.client.name.toLowerCase();
            bValue = b.client.name.toLowerCase();
            break;
          case 'project':
            aValue = a.name.toLowerCase();
            bValue = b.name.toLowerCase();
            break;
          case 'status':
            aValue = a.status;
            bValue = b.status;
            break;
          case 'health':
            const healthOrder = { green: 0, yellow: 1, red: 2 };
            aValue = healthOrder[getDisplayHealthStatus(a) as keyof typeof healthOrder] ?? 3;
            bValue = healthOrder[getDisplayHealthStatus(b) as keyof typeof healthOrder] ?? 3;
            break;
          case 'last_activity':
            aValue = a.last_activity_at ? new Date(a.last_activity_at).getTime() : 0;
            bValue = b.last_activity_at ? new Date(b.last_activity_at).getTime() : 0;
            break;
          case 'next_call':
            aValue = a.nextCall?.start_time ? new Date(a.nextCall.start_time).getTime() : 0;
            bValue = b.nextCall?.start_time ? new Date(b.nextCall.start_time).getTime() : 0;
            break;
          case 'tasks':
            aValue = a.openTasksCount;
            bValue = b.openTasksCount;
            break;
          default:
            aValue = a.updated_at ? new Date(a.updated_at).getTime() : 0;
            bValue = b.updated_at ? new Date(b.updated_at).getTime() : 0;
        }

        if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
  }, [projects, statusFilter, healthFilter, clientFilter, searchQuery, sortColumn, sortDirection, getDisplayHealthStatus]);

  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;

  const paginatedProjects = useMemo(() => {
    return filteredProjects.slice(startIndex, endIndex);
  }, [filteredProjects, startIndex, endIndex]);

  const totalPages = Math.ceil(filteredProjects.length / itemsPerPage);

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
    setExpandedProjects(new Set());
  }, []);

  const getStatusBadge = (status: string) => {
    const styles = {
      OPEN: 'bg-blue-100 text-blue-800',
      IN_PROGRESS: 'bg-purple-100 text-purple-800',
      ON_HOLD: 'bg-gray-100 text-gray-800',
      WAITING_ON_CLIENT: 'bg-orange-100 text-orange-800',
      COMPLETED: 'bg-green-100 text-green-800',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status as keyof typeof styles]}`}>
        {status.replace(/_/g, ' ')}
      </span>
    );
  };

  const formatDate = (date: string | null) => {
    if (!date) return 'None scheduled';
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

  const getRelativeTime = (date: string | null) => {
    if (!date) return 'Never';
    const diff = Date.now() - new Date(date).getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
    return `${Math.floor(days / 30)} months ago`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-gray-500">Loading projects...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 lg:space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm sm:text-base text-gray-600 mt-1">Overview of upcoming calls and active projects</p>
      </div>

      {urgentItems.length > 0 && (
        <div>
          <div
            className="flex flex-wrap items-center gap-2 sm:gap-3 mb-4 cursor-pointer select-none"
            onClick={() => setUrgentItemsExpanded(!urgentItemsExpanded)}
          >
            <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6 text-red-600" />
            <h2 className="text-lg sm:text-xl font-semibold text-gray-900">Urgent Action Items</h2>
            <span className="px-2 sm:px-3 py-1 bg-red-100 text-red-700 text-xs sm:text-sm font-medium rounded-full">
              {urgentItems.length} item{urgentItems.length !== 1 ? 's' : ''}
            </span>
            <button
              className="ml-auto p-1 hover:bg-gray-100 rounded-lg transition-colors"
              aria-label={urgentItemsExpanded ? 'Collapse section' : 'Expand section'}
            >
              {urgentItemsExpanded ? (
                <ChevronUp className="w-5 h-5 text-gray-600" />
              ) : (
                <ChevronDown className="w-5 h-5 text-gray-600" />
              )}
            </button>
          </div>
          {urgentItemsExpanded && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
              {urgentItems.map((item) => {
                const urgencyStyles = {
                  critical: 'bg-red-50 border-red-300',
                  high: 'bg-orange-50 border-orange-300',
                  medium: 'bg-yellow-50 border-yellow-300',
                };
                const urgencyBadgeStyles = {
                  critical: 'bg-red-600 text-white',
                  high: 'bg-orange-600 text-white',
                  medium: 'bg-yellow-600 text-white',
                };
                const urgencyIconStyles = {
                  critical: 'text-red-600',
                  high: 'text-orange-600',
                  medium: 'text-yellow-600',
                };

                const handleItemClick = () => {
                  const actualId = item.id.replace(/^(task|call|project|call-prep)-/, '');
                  if (item.type === 'task' && onNavigateToTask) {
                    onNavigateToTask(actualId);
                  } else if (item.type === 'call' && onNavigateToCall) {
                    onNavigateToCall(actualId);
                  } else if (item.type === 'project' && onNavigateToProject) {
                    onNavigateToProject(actualId);
                  }
                };

                return (
                  <div
                    key={item.id}
                    onClick={handleItemClick}
                    className={`rounded-lg border-2 p-4 ${urgencyStyles[item.urgency]} hover:shadow-md transition-shadow cursor-pointer`}
                  >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 mt-1">
                      {item.type === 'task' && <CheckCircle2 className={`w-5 h-5 ${urgencyIconStyles[item.urgency]}`} />}
                      {item.type === 'project' && <TrendingDown className={`w-5 h-5 ${urgencyIconStyles[item.urgency]}`} />}
                      {item.type === 'call' && <Video className={`w-5 h-5 ${urgencyIconStyles[item.urgency]}`} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h3 className="font-semibold text-gray-900 text-base">{item.title}</h3>
                        <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase flex-shrink-0 ${urgencyBadgeStyles[item.urgency]}`}>
                          {item.urgency}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {item.clientName && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-gray-500">Client:</span>
                            <span className="text-sm font-medium text-gray-900">{item.clientName}</span>
                          </div>
                        )}
                        {item.projectName && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-gray-500">Project:</span>
                            <span className="text-sm text-gray-700">{item.projectName}</span>
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-2 border-t border-current/20">
                          <AlertCircle className={`w-4 h-4 ${urgencyIconStyles[item.urgency]}`} />
                          <span className={`text-sm font-medium ${urgencyIconStyles[item.urgency]}`}>
                            {item.actionRequired}
                          </span>
                        </div>

                        {item.dueDate && (
                          <div className="flex items-center gap-2 text-xs text-gray-600">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {new Date(item.dueDate).toLocaleDateString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                hour: item.type === 'call' ? 'numeric' : undefined,
                                minute: item.type === 'call' ? '2-digit' : undefined,
                              })}
                            </span>
                          </div>
                        )}

                        {item.description && (
                          <p className="text-sm text-gray-600 line-clamp-2 mt-1">{item.description}</p>
                        )}
                      </div>
                    </div>
                  </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {upcomingCalls.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg sm:text-xl font-semibold text-gray-900">Upcoming Calls</h2>
            <Calendar className="w-5 h-5 text-gray-400" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {upcomingCalls.map((call) => (
              <div
                key={call.id}
                onClick={() => onNavigateToCall?.(call.id)}
                className="bg-white rounded-lg shadow border border-gray-200 p-4 hover:shadow-md transition-shadow cursor-pointer"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900 mb-1">{call.title}</h3>
                    {call.client && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-blue-600">{call.client.name}</span>
                        {call.client.internal_code && (
                          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                            {call.client.internal_code}
                          </span>
                        )}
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
                  {call.attendees && call.attendees.length > 0 && (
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
            ))}
          </div>
        </div>
      )}

      <div className="mb-4">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-900">Active Projects</h2>
      </div>

      <div className="bg-white rounded-lg shadow mb-6 p-4 sm:p-6">
        <div className="mb-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search projects, clients..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm sm:text-base"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
              <option value="WAITING_ON_CLIENT">Waiting on Client</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Health</label>
            <select
              value={healthFilter}
              onChange={(e) => setHealthFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Health</option>
              <option value="green">Green</option>
              <option value="yellow">Yellow</option>
              <option value="red">Red</option>
            </select>
          </div>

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

          <div className="sm:flex sm:items-end">
            <button
              onClick={() => {
                setStatusFilter('');
                setHealthFilter('');
                setClientFilter('');
                setSearchQuery('');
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
                <th
                  onClick={() => handleSort('client')}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    Client
                    {getSortIcon('client')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('project')}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    Project
                    {getSortIcon('project')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('status')}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    Status
                    {getSortIcon('status')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('health')}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    Health
                    {getSortIcon('health')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('last_activity')}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    Last Activity
                    {getSortIcon('last_activity')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('next_call')}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    Next Call
                    {getSortIcon('next_call')}
                  </div>
                </th>
                <th
                  onClick={() => handleSort('tasks')}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    Tasks
                    {getSortIcon('tasks')}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                    No projects found
                  </td>
                </tr>
              ) : (
                paginatedProjects.map((project) => {
                  const isExpanded = expandedProjects.has(project.id);
                  const tasks = projectTasks.get(project.id) || [];
                  return (
                    <React.Fragment key={project.id}>
                      <tr
                        onClick={(e) => toggleProjectExpansion(project.id, e)}
                        className="hover:bg-gray-50 transition-colors cursor-pointer"
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            {isExpanded ? (
                              <ChevronDown className="w-5 h-5 text-gray-400 flex-shrink-0" />
                            ) : (
                              <ChevronUp className="w-5 h-5 text-gray-400 flex-shrink-0 transform rotate-180" />
                            )}
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-gray-900">{project.client.name}</span>
                              {project.client.internal_code && (
                                <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                  {project.client.internal_code}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900">{project.name}</div>
                      {project.description && (
                        <div className="text-sm text-gray-500 truncate max-w-xs">{project.description}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <select
                        value={project.status}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleStatusUpdate(project.id, e.target.value);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-1 rounded-full text-xs font-medium border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        style={{
                          backgroundColor: project.status === 'OPEN' ? '#dbeafe' :
                                          project.status === 'IN_PROGRESS' ? '#e9d5ff' :
                                          project.status === 'ON_HOLD' ? '#f3f4f6' :
                                          project.status === 'WAITING_ON_CLIENT' ? '#fed7aa' : '#dcfce7',
                          color: project.status === 'OPEN' ? '#1e40af' :
                                project.status === 'IN_PROGRESS' ? '#6b21a8' :
                                project.status === 'ON_HOLD' ? '#1f2937' :
                                project.status === 'WAITING_ON_CLIENT' ? '#c2410c' : '#166534'
                        }}
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="IN_PROGRESS">IN PROGRESS</option>
                        <option value="ON_HOLD">ON HOLD</option>
                        <option value="WAITING_ON_CLIENT">WAITING ON CLIENT</option>
                        <option value="COMPLETED">COMPLETED</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <HealthBadge
                        status={getDisplayHealthStatus(project)}
                        isOverridden={!!project.manual_health_status}
                        size="sm"
                      />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {getRelativeTime(project.last_activity_at)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {project.nextCall ? formatDate(project.nextCall.start_time) : 'None scheduled'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-4 text-sm">
                        <div className="flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4 text-gray-400" />
                          <span className="text-gray-700">{project.openTasksCount}</span>
                        </div>
                        {project.overdueTasksCount > 0 && (
                          <div className="flex items-center gap-1">
                            <AlertCircle className="w-4 h-4 text-red-500" />
                            <span className="text-red-700 font-medium">{project.overdueTasksCount}</span>
                          </div>
                        )}
                      </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${project.id}-tasks`}>
                          <td colSpan={7} className="px-0 py-0 bg-gray-50">
                            {tasks.length === 0 ? (
                              <div className="px-12 py-6 text-sm text-gray-500 text-center">
                                No tasks for this project
                              </div>
                            ) : (
                              <div className="px-12 py-4">
                                <div className="space-y-2">
                                  {tasks.map((task) => {
                                    const isOverdue = task.due_date && new Date(task.due_date) < new Date();
                                    const statusColors = {
                                      'TO_DO': 'bg-gray-100 text-gray-700',
                                      'IN_PROGRESS': 'bg-blue-100 text-blue-700',
                                      'BLOCKED': 'bg-red-100 text-red-700',
                                      'WAITING_ON_CLIENT': 'bg-yellow-100 text-yellow-700',
                                      'COMPLETED': 'bg-green-100 text-green-700',
                                    };
                                    const priorityColors = {
                                      'LOW': 'text-gray-500',
                                      'MEDIUM': 'text-blue-600',
                                      'HIGH': 'text-orange-600',
                                      'URGENT': 'text-red-600',
                                    };

                                    return (
                                      <div
                                        key={task.id}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onNavigateToTask?.(task.id);
                                        }}
                                        className="flex items-center gap-4 p-3 bg-white rounded-lg border border-gray-200 hover:shadow-sm transition-shadow cursor-pointer"
                                      >
                                        <div className="flex-1 min-w-0">
                                          <div className="flex items-center gap-2 mb-1">
                                            <span className="font-medium text-gray-900">{task.title}</span>
                                            {isOverdue && (
                                              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                                            )}
                                          </div>
                                          {task.description && (
                                            <p className="text-sm text-gray-600 truncate">{task.description}</p>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-3 flex-shrink-0">
                                          {task.priority && (
                                            <span className={`text-xs font-medium uppercase ${priorityColors[task.priority as keyof typeof priorityColors]}`}>
                                              {task.priority}
                                            </span>
                                          )}
                                          {task.due_date && (
                                            <div className={`flex items-center gap-1 text-sm ${isOverdue ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                                              <Clock className="w-4 h-4" />
                                              <span>{formatDate(task.due_date)}</span>
                                            </div>
                                          )}
                                          <span className={`px-2 py-1 text-xs font-medium rounded-full ${statusColors[task.status as keyof typeof statusColors]}`}>
                                            {task.status.replace(/_/g, ' ')}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
            </div>
          </div>
        </div>

        {filteredProjects.length > 0 && totalPages > 1 && (
          <div className="px-6 py-4 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <div className="text-sm text-gray-700">
                Showing <span className="font-medium">{startIndex + 1}</span> to{' '}
                <span className="font-medium">{Math.min(endIndex, filteredProjects.length)}</span> of{' '}
                <span className="font-medium">{filteredProjects.length}</span> projects
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-5 h-5 text-gray-600" />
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
                            currentPage === page
                              ? 'bg-blue-600 text-white'
                              : 'border border-gray-300 hover:bg-gray-50 text-gray-700'
                          }`}
                        >
                          {page}
                        </button>
                      );
                    } else if (
                      page === currentPage - 2 ||
                      page === currentPage + 2
                    ) {
                      return (
                        <span key={page} className="px-2 text-gray-500">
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
                  className="p-2 rounded-lg border border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-5 h-5 text-gray-600" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
