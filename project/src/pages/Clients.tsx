import { useState, useEffect, FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import { ArrowLeft, AlertCircle, Calendar, CheckSquare, Plus, X, Trash2, TrendingUp, TrendingDown, Phone, MessageSquare, ChevronDown, ChevronRight, Edit, GitMerge } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { HealthBadge } from '../components/HealthBadge';
import { CallDetails } from '../components/CallDetails';

type Client = Database['public']['Tables']['clients']['Row'];
type ClientIntegrationConfig = Database['public']['Tables']['client_integration_configs']['Row'];
type Project = Database['public']['Tables']['projects']['Row'];
type Task = Database['public']['Tables']['tasks']['Row'];
type Call = Database['public']['Tables']['calls']['Row'];
type AvomaCall = Database['public']['Tables']['avoma_calls']['Row'];
type User = Database['public']['Tables']['users']['Row'];

interface ClientWithStats extends Client {
  openProjectsCount: number;
  overdueTasksCount: number;
  nextCall: Call | null;
}

interface ClientsProps {
  onNavigateToProject?: (projectId: string) => void;
  onNavigateToTask?: (taskId: string) => void;
}

export default function Clients({ onNavigateToProject, onNavigateToTask }: ClientsProps = {}) {
  const { user: authUser } = useAuth();
  const [clients, setClients] = useState<ClientWithStats[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [clientProjects, setClientProjects] = useState<Project[]>([]);
  const [clientTasks, setClientTasks] = useState<Task[]>([]);
  const [clientAvomaCalls, setClientAvomaCalls] = useState<AvomaCall[]>([]);
  const [selectedCall, setSelectedCall] = useState<AvomaCall | null>(null);
  const [integrationConfig, setIntegrationConfig] = useState<ClientIntegrationConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingConfig, setEditingConfig] = useState(false);
  const [showNewClientModal, setShowNewClientModal] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [expandedClients, setExpandedClients] = useState<Set<string>>(new Set());
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [editingHealthForClient, setEditingHealthForClient] = useState<string | null>(null);
  const [editingStatusForClient, setEditingStatusForClient] = useState<string | null>(null);
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [selectedClientsForMerge, setSelectedClientsForMerge] = useState<Set<string>>(new Set());
  const [isMergeMode, setIsMergeMode] = useState(false);

  useEffect(() => {
    loadClients();
    loadUsers();
  }, []);

  useEffect(() => {
    if (selectedClient) {
      loadClientDetails(selectedClient.id);
    }
  }, [selectedClient]);

  const loadUsers = async () => {
    const { data } = await supabase.from('users').select('*');
    if (data) setUsers(data);
  };

  const loadClients = async () => {
    setLoading(true);

    const [clientsResult, projectsResult, tasksResult, callsResult] = await Promise.all([
      supabase.from('clients').select('*').order('name'),
      supabase.from('projects').select('*'),
      supabase.from('tasks').select('*'),
      supabase.from('calls').select('*').gte('start_time', new Date().toISOString()),
    ]);

    if (clientsResult.data && projectsResult.data && tasksResult.data && callsResult.data) {
      const projects = projectsResult.data;
      const tasks = tasksResult.data;
      const calls = callsResult.data;
      const now = new Date();

      setAllProjects(projects);

      const clientsWithStats: ClientWithStats[] = clientsResult.data.map(client => {
        const clientProjects = projects.filter(p => p.client_id === client.id);
        const openProjects = clientProjects.filter(p => p.status !== 'COMPLETED');
        const clientTasks = tasks.filter(t => t.client_id === client.id && t.status !== 'COMPLETED');
        const overdueTasks = clientTasks.filter(t => t.due_date && new Date(t.due_date) < now);
        const clientCalls = calls
          .filter(c => c.client_id === client.id)
          .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

        return {
          ...client,
          openProjectsCount: openProjects.length,
          overdueTasksCount: overdueTasks.length,
          nextCall: clientCalls[0] || null,
        };
      });

      setClients(clientsWithStats);
    }

    setLoading(false);
  };

  const loadClientDetails = async (clientId: string) => {
    const [projectsResult, tasksResult, avomaCallsResult, configResult] = await Promise.all([
      supabase.from('projects').select('*').eq('client_id', clientId),
      supabase.from('tasks').select('*').eq('client_id', clientId).order('due_date'),
      supabase.from('avoma_calls').select('*').eq('client_id', clientId).order('timestamp', { ascending: false }),
      supabase.from('client_integration_configs').select('*').eq('client_id', clientId).maybeSingle(),
    ]);

    if (projectsResult.data) setClientProjects(projectsResult.data);
    if (tasksResult.data) setClientTasks(tasksResult.data);
    if (avomaCallsResult.data) setClientAvomaCalls(avomaCallsResult.data);
    setIntegrationConfig(configResult.data);
  };

  const handleUpdateConfig = async (updates: Partial<ClientIntegrationConfig>) => {
    if (!selectedClient) return;

    if (integrationConfig) {
      const { error } = await supabase
        .from('client_integration_configs')
        .update(updates)
        .eq('id', integrationConfig.id);

      if (!error) {
        setIntegrationConfig({ ...integrationConfig, ...updates } as ClientIntegrationConfig);
        setEditingConfig(false);
      }
    } else {
      const { data, error } = await supabase
        .from('client_integration_configs')
        .insert({ client_id: selectedClient.id, ...updates })
        .select()
        .single();

      if (!error && data) {
        setIntegrationConfig(data);
        setEditingConfig(false);
      }
    }
  };

  const handleCreateClient = async (clientData: any) => {
    const { error } = await supabase.from('clients').insert(clientData);
    if (!error) {
      setShowNewClientModal(false);
      await loadClients();
    }
  };

  const handleCreateProject = async (projectData: any) => {
    console.log('handleCreateProject called with:', projectData);
    console.log('Selected client:', selectedClient?.id);

    const { data: { session } } = await supabase.auth.getSession();
    console.log('Current session:', session ? 'authenticated' : 'not authenticated');

    const insertData = {
      ...projectData,
      client_id: selectedClient?.id,
    };
    console.log('Inserting:', insertData);

    const { data, error } = await supabase.from('projects').insert(insertData).select();

    console.log('Insert result - data:', data, 'error:', error);

    if (error) {
      console.error('Error creating project:', error);
      alert(`Error creating project: ${error.message}`);
      return;
    }

    console.log('Project created successfully:', data);
    setShowNewProjectModal(false);
    if (selectedClient) {
      await loadClientDetails(selectedClient.id);
    }
  };

  const handleUpdateClient = async (clientId: string, updates: Partial<Client>) => {
    const { error } = await supabase.from('clients').update(updates).eq('id', clientId);
    if (!error) {
      setEditingClient(null);
      await loadClients();
    }
  };

  const handleDeleteClient = async (clientId: string, clientName: string) => {
    if (!confirm(`Are you sure you want to delete "${clientName}"? This will also delete all associated projects, tasks, calls, and integration configs.`)) {
      return;
    }
    const { error } = await supabase.from('clients').delete().eq('id', clientId);
    if (!error) {
      await loadClients();
      if (selectedClient?.id === clientId) {
        setSelectedClient(null);
      }
    }
  };

  const toggleClientExpanded = (clientId: string) => {
    const newExpanded = new Set(expandedClients);
    if (newExpanded.has(clientId)) {
      newExpanded.delete(clientId);
    } else {
      newExpanded.add(clientId);
    }
    setExpandedClients(newExpanded);
  };

  const handleUpdateClientHealth = async (clientId: string, healthStatus: string | null) => {
    const { error } = await supabase
      .from('clients')
      .update({ manual_health_status: healthStatus })
      .eq('id', clientId);

    if (!error) {
      setEditingHealthForClient(null);
      await loadClients();
    }
  };

  const handleUpdateClientStatus = async (clientId: string, status: string) => {
    const { error } = await supabase
      .from('clients')
      .update({ status })
      .eq('id', clientId);

    if (!error) {
      setEditingStatusForClient(null);
      await loadClients();
    }
  };

  const handleDeleteProject = async (projectId: string, projectName: string) => {
    if (!confirm(`Are you sure you want to delete "${projectName}"?`)) {
      return;
    }
    const { error } = await supabase.from('projects').delete().eq('id', projectId);
    if (!error && selectedClient) {
      await loadClientDetails(selectedClient.id);
    }
  };

  const handleUpdateProjectClient = async (projectId: string, newClientId: string | null) => {
    const { error } = await supabase
      .from('projects')
      .update({ client_id: newClientId })
      .eq('id', projectId);

    if (!error) {
      await loadClients();
    }
  };

  const handleCreateTask = async (taskData: any) => {
    const { error } = await supabase.from('tasks').insert(taskData);
    if (!error) {
      setShowNewTaskModal(false);
      if (selectedClient) {
        await loadClientDetails(selectedClient.id);
      }
    }
  };

  const toggleClientForMerge = (clientId: string) => {
    const newSelected = new Set(selectedClientsForMerge);
    if (newSelected.has(clientId)) {
      newSelected.delete(clientId);
    } else {
      newSelected.add(clientId);
    }
    setSelectedClientsForMerge(newSelected);
  };

  const startMergeMode = () => {
    setIsMergeMode(true);
    setSelectedClientsForMerge(new Set());
  };

  const cancelMergeMode = () => {
    setIsMergeMode(false);
    setSelectedClientsForMerge(new Set());
  };

  const openMergeModal = () => {
    if (selectedClientsForMerge.size < 2) {
      alert('Please select at least 2 clients to merge');
      return;
    }
    setShowMergeModal(true);
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      ACTIVE: 'bg-green-100 text-green-800',
      PAUSED: 'bg-yellow-100 text-yellow-800',
      INACTIVE: 'bg-gray-100 text-gray-800',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status as keyof typeof styles]}`}>
        {status}
      </span>
    );
  };

  const getHealthBadge = (health: string) => {
    const styles = {
      GREEN: 'bg-green-100 text-green-800',
      YELLOW: 'bg-yellow-100 text-yellow-800',
      RED: 'bg-red-100 text-red-800',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[health as keyof typeof styles]}`}>
        {health}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-gray-500">Loading clients...</div>
      </div>
    );
  }

  if (selectedClient) {
    const openTasks = clientTasks.filter(t => t.status !== 'COMPLETED');
    const overdueTasks = openTasks.filter(t => t.due_date && new Date(t.due_date) < new Date());

    return (
      <div className="space-y-6">
        <button
          onClick={() => setSelectedClient(null)}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm sm:text-base">Back to clients</span>
        </button>

        <div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-2">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{selectedClient.name}</h1>
              {getStatusBadge(selectedClient.status)}
              {(selectedClient.manual_health_status || selectedClient.system_health_status) && (
                <div className="flex items-center gap-2">
                  <HealthBadge
                    status={selectedClient.manual_health_status || selectedClient.system_health_status!}
                    size="lg"
                    showScore
                    score={selectedClient.system_health_score || undefined}
                  />
                  {selectedClient.manual_health_status && (
                    <span className="text-xs text-gray-500 italic">manual override</span>
                  )}
                </div>
              )}
            </div>
          </div>
          {selectedClient.internal_code && (
            <p className="text-gray-600">Code: {selectedClient.internal_code}</p>
          )}
          {selectedClient.last_call_date && (
            <p className="text-sm text-gray-500 mt-1">
              Last call: {new Date(selectedClient.last_call_date).toLocaleDateString()}
              {selectedClient.total_calls && ` • ${selectedClient.total_calls} total calls`}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3 mb-2">
              <CheckSquare className="w-5 h-5 text-blue-500" />
              <h3 className="font-semibold text-gray-900">Open Tasks</h3>
            </div>
            <p className="text-3xl font-bold text-gray-900">{openTasks.length}</p>
            {overdueTasks.length > 0 && (
              <p className="text-sm text-red-600 mt-1">{overdueTasks.length} overdue</p>
            )}
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3 mb-2">
              <CheckSquare className="w-5 h-5 text-green-500" />
              <h3 className="font-semibold text-gray-900">Open Projects</h3>
            </div>
            <p className="text-3xl font-bold text-gray-900">
              {clientProjects.filter(p => p.status !== 'COMPLETED').length}
            </p>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3 mb-2">
              <Calendar className="w-5 h-5 text-purple-500" />
              <h3 className="font-semibold text-gray-900">Next Call</h3>
            </div>
            <p className="text-lg font-medium text-gray-900">
              {clients.find(c => c.id === selectedClient.id)?.nextCall
                ? new Date(clients.find(c => c.id === selectedClient.id)!.nextCall!.start_time).toLocaleDateString()
                : 'None scheduled'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          <div className="bg-white rounded-lg shadow">
            <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900">Projects</h2>
              <button
                onClick={() => setShowNewProjectModal(true)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                <Plus className="w-3 h-3 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">New Project</span>
                <span className="sm:hidden">New</span>
              </button>
            </div>
            <div className="p-6">
              {clientProjects.length === 0 ? (
                <p className="text-center text-gray-500 py-8">No projects</p>
              ) : (
                <div className="space-y-3">
                  {clientProjects.map(project => (
                    <div
                      key={project.id}
                      onClick={() => onNavigateToProject?.(project.id)}
                      className="p-4 border border-gray-200 rounded-lg group cursor-pointer hover:border-blue-300 hover:shadow-sm transition-all"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <h3 className="font-medium text-gray-900 flex-1 group-hover:text-blue-600 transition-colors">{project.name}</h3>
                        <div className="flex items-center gap-2">
                          {getHealthBadge(project.health)}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteProject(project.id, project.name);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1 text-red-600 hover:bg-red-50 rounded transition-opacity"
                            title="Delete project"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-sm text-gray-600">{project.status.replace(/_/g, ' ')}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow">
            <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900">Tasks</h2>
              <button
                onClick={() => setShowNewTaskModal(true)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                <Plus className="w-3 h-3 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">New Task</span>
                <span className="sm:hidden">New</span>
              </button>
            </div>
            <div className="p-6 max-h-96 overflow-y-auto">
              {clientTasks.length === 0 ? (
                <p className="text-center text-gray-500 py-8">No tasks</p>
              ) : (
                <div className="space-y-3">
                  {clientTasks.map(task => {
                    const isOverdue = task.due_date && new Date(task.due_date) < new Date();
                    return (
                      <div
                        key={task.id}
                        onClick={() => onNavigateToTask?.(task.id)}
                        className={`p-4 border rounded-lg cursor-pointer transition-all ${
                          isOverdue
                            ? 'border-red-200 bg-red-50 hover:border-red-300 hover:shadow-sm'
                            : 'border-gray-200 hover:border-blue-300 hover:shadow-sm'
                        }`}
                      >
                        <div className="flex items-start gap-2 mb-1">
                          {isOverdue && <AlertCircle className="w-4 h-4 text-red-500 mt-0.5" />}
                          <h3 className="font-medium text-gray-900 flex-1 hover:text-blue-600 transition-colors">{task.title}</h3>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-600">{task.source}</span>
                          {task.due_date && (
                            <span className={isOverdue ? 'text-red-700' : 'text-gray-600'}>
                              {new Date(task.due_date).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {clientAvomaCalls.length > 0 && (
          <div className="mb-8">
            <div className="bg-white rounded-lg shadow overflow-hidden">
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-6 border-b border-gray-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-blue-600 rounded-lg">
                      <Phone className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h2 className="text-xl font-semibold text-gray-900">Client Intelligence</h2>
                      <p className="text-sm text-gray-600 mt-1">Insights from {clientAvomaCalls.length} recorded calls</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
                  <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-4 border border-green-200">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium text-gray-700">Avg Sentiment</h4>
                      {selectedClient.avoma_sentiment_score && selectedClient.avoma_sentiment_score >= 60 ? (
                        <TrendingUp className="w-4 h-4 text-green-600" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-red-600" />
                      )}
                    </div>
                    <div className="text-2xl font-bold text-gray-900">{selectedClient.avoma_sentiment_score || 50}/100</div>
                    {(selectedClient.avoma_metrics as any)?.sentimentTrend && (
                      <p className="text-xs text-gray-600 mt-1 capitalize">{(selectedClient.avoma_metrics as any).sentimentTrend}</p>
                    )}
                  </div>

                  <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-lg p-4 border border-amber-200">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium text-gray-700">Risk Score</h4>
                      <AlertCircle className={`w-4 h-4 ${(selectedClient.avoma_risk_score || 100) < 70 ? 'text-amber-600' : 'text-green-600'}`} />
                    </div>
                    <div className="text-2xl font-bold text-gray-900">{selectedClient.avoma_risk_score || 100}/100</div>
                    {(selectedClient.avoma_metrics as any)?.uniqueRiskFlags && (selectedClient.avoma_metrics as any).uniqueRiskFlags.length > 0 && (
                      <p className="text-xs text-amber-700 mt-1">{(selectedClient.avoma_metrics as any).uniqueRiskFlags.length} risk flags</p>
                    )}
                  </div>

                  <div className="bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg p-4 border border-blue-200">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium text-gray-700">Engagement</h4>
                      <MessageSquare className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="text-2xl font-bold text-gray-900">{selectedClient.avoma_engagement_score || 50}%</div>
                    <p className="text-xs text-gray-600 mt-1">Client talk time</p>
                  </div>

                  <div className="bg-gradient-to-br from-gray-50 to-slate-50 rounded-lg p-4 border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium text-gray-700">Talk Balance</h4>
                      <Calendar className="w-4 h-4 text-gray-600" />
                    </div>
                    <div className="flex items-center space-x-2">
                      <div className="flex-1">
                        <div className="text-xs text-gray-600 mb-1">Client</div>
                        <div className="text-sm font-semibold text-gray-900">{selectedClient.avg_talk_time_client || 50}%</div>
                      </div>
                      <div className="flex-1">
                        <div className="text-xs text-gray-600 mb-1">Team</div>
                        <div className="text-sm font-semibold text-gray-900">{selectedClient.avg_talk_time_team || 50}%</div>
                      </div>
                    </div>
                  </div>
                </div>

                {(selectedClient.avoma_metrics as any)?.uniqueRiskFlags && (selectedClient.avoma_metrics as any).uniqueRiskFlags.length > 0 && (
                  <div className="mb-6">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">Active Risk Flags</h4>
                    <div className="flex flex-wrap gap-2">
                      {(selectedClient.avoma_metrics as any).uniqueRiskFlags.map((risk: string, index: number) => (
                        <span
                          key={index}
                          className="px-3 py-1 bg-amber-50 text-amber-700 rounded-full text-xs font-medium border border-amber-200"
                        >
                          {risk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {(selectedClient.avoma_metrics as any)?.topTopics && (selectedClient.avoma_metrics as any).topTopics.length > 0 && (
                  <div className="mb-6">
                    <h4 className="text-sm font-medium text-gray-700 mb-3">Top Discussion Topics</h4>
                    <div className="flex flex-wrap gap-2">
                      {(selectedClient.avoma_metrics as any).topTopics.slice(0, 8).map((topic: string, index: number) => (
                        <span
                          key={index}
                          className="px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-medium border border-blue-200"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-sm font-medium text-gray-700 mb-3">Recent Calls</h4>
                  <div className="space-y-3">
                    {clientAvomaCalls.slice(0, 5).map((call) => (
                      <div
                        key={call.id}
                        onClick={() => setSelectedCall(call)}
                        className="p-4 border border-gray-200 rounded-lg hover:border-blue-300 hover:bg-blue-50 transition-all cursor-pointer group"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-3 mb-2">
                              <Phone className="w-4 h-4 text-gray-400" />
                              <span className="text-sm font-medium text-gray-900">
                                {new Date(call.timestamp).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {call.sentiment_client && (
                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                  call.sentiment_client === 'positive'
                                    ? 'bg-green-100 text-green-700'
                                    : call.sentiment_client === 'negative'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-gray-100 text-gray-700'
                                }`}>
                                  {call.sentiment_client}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center space-x-4 text-xs text-gray-600">
                              {call.talk_time_client_percentage && (
                                <span>Client: {call.talk_time_client_percentage}% talk time</span>
                              )}
                              {call.risk_flags && call.risk_flags.length > 0 && (
                                <span className="text-amber-600">
                                  {call.risk_flags.length} risk{call.risk_flags.length > 1 ? 's' : ''}
                                </span>
                              )}
                              {call.topics && call.topics.length > 0 && (
                                <span>{call.topics.length} topics</span>
                              )}
                            </div>
                          </div>
                          <button className="text-gray-400 group-hover:text-blue-600 transition-colors">
                            →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">Integration Configuration</h2>
            {!editingConfig && (
              <button
                onClick={() => setEditingConfig(true)}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Edit
              </button>
            )}
          </div>
          <div className="p-6">
            {editingConfig ? (
              <ConfigEditor
                config={integrationConfig}
                onSave={handleUpdateConfig}
                onCancel={() => setEditingConfig(false)}
              />
            ) : (
              <ConfigDisplay config={integrationConfig} />
            )}
          </div>
        </div>

        {showNewProjectModal && (
          <NewProjectModal
            onClose={() => setShowNewProjectModal(false)}
            onCreate={handleCreateProject}
            users={users}
          />
        )}

        {showNewTaskModal && (
          <NewTaskModal
            clientId={selectedClient.id}
            projects={clientProjects}
            onClose={() => setShowNewTaskModal(false)}
            onCreate={handleCreateTask}
          />
        )}

        {selectedCall && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="max-w-4xl w-full max-h-[90vh] overflow-y-auto">
              <CallDetails call={selectedCall} onClose={() => setSelectedCall(null)} />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Clients</h1>
          <p className="text-sm sm:text-base text-gray-600 mt-1">Manage your client accounts and integrations</p>
        </div>
        <div className="flex items-center gap-2">
          {isMergeMode ? (
            <>
              <button
                onClick={cancelMergeMode}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 whitespace-nowrap"
              >
                <X className="w-5 h-5" />
                <span>Cancel</span>
              </button>
              <button
                onClick={openMergeModal}
                disabled={selectedClientsForMerge.size < 2}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <GitMerge className="w-5 h-5" />
                <span>Merge ({selectedClientsForMerge.size})</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={startMergeMode}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 whitespace-nowrap"
              >
                <GitMerge className="w-5 h-5" />
                <span className="hidden sm:inline">Merge Clients</span>
                <span className="sm:hidden">Merge</span>
              </button>
              <button
                onClick={() => setShowNewClientModal(true)}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 whitespace-nowrap"
              >
                <Plus className="w-5 h-5" />
                <span className="hidden sm:inline">New Client</span>
                <span className="sm:hidden">New</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <div className="inline-block min-w-full align-middle">
            <div className="overflow-hidden">
              <table className="min-w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              {isMergeMode && (
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-8">
                  <input
                    type="checkbox"
                    checked={selectedClientsForMerge.size === clients.length && clients.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedClientsForMerge(new Set(clients.map(c => c.id)));
                      } else {
                        setSelectedClientsForMerge(new Set());
                      }
                    }}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                </th>
              )}
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-8">
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Client
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Health
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Open Projects
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Overdue Tasks
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Next Call
              </th>
              {!isMergeMode && (
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {clients.map((client) => {
              const isExpanded = expandedClients.has(client.id);
              const clientProjects = allProjects.filter(p => p.client_id === client.id);

              return (
                <>
                  <tr
                    key={client.id}
                    className={`hover:bg-gray-50 transition-colors group ${
                      selectedClientsForMerge.has(client.id) ? 'bg-blue-50' : ''
                    }`}
                  >
                    {isMergeMode && (
                      <td className="px-6 py-4 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={selectedClientsForMerge.has(client.id)}
                          onChange={() => toggleClientForMerge(client.id)}
                          className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                        />
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleClientExpanded(client.id);
                        }}
                        className="p-1 hover:bg-gray-200 rounded transition-colors"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-gray-600" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-gray-600" />
                        )}
                      </button>
                    </td>
                    <td
                      className="px-6 py-4 whitespace-nowrap cursor-pointer"
                      onClick={() => setSelectedClient(client)}
                    >
                      <div>
                        <div className="font-medium text-gray-900">{client.name}</div>
                        {client.internal_code && (
                          <div className="text-sm text-gray-500">{client.internal_code}</div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap relative">
                      {editingStatusForClient === client.id ? (
                        <div className="absolute z-10 mt-1 w-40 bg-white rounded-lg shadow-lg border border-gray-200 py-2">
                          <button
                            onClick={() => handleUpdateClientStatus(client.id, 'ACTIVE')}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2"
                          >
                            {getStatusBadge('ACTIVE')}
                          </button>
                          <button
                            onClick={() => handleUpdateClientStatus(client.id, 'PAUSED')}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2"
                          >
                            {getStatusBadge('PAUSED')}
                          </button>
                          <button
                            onClick={() => handleUpdateClientStatus(client.id, 'INACTIVE')}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2"
                          >
                            {getStatusBadge('INACTIVE')}
                          </button>
                          <div className="border-t border-gray-200 my-1"></div>
                          <button
                            onClick={() => setEditingStatusForClient(null)}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 text-sm text-gray-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingStatusForClient(client.id);
                          }}
                          className="cursor-pointer hover:opacity-75 transition-opacity inline-block"
                        >
                          {getStatusBadge(client.status)}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap relative">
                      {editingHealthForClient === client.id ? (
                        <div className="absolute z-10 mt-1 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-2">
                          <button
                            onClick={() => handleUpdateClientHealth(client.id, 'green')}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2"
                          >
                            <HealthBadge status="green" />
                            <span className="text-sm">Green</span>
                          </button>
                          <button
                            onClick={() => handleUpdateClientHealth(client.id, 'yellow')}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2"
                          >
                            <HealthBadge status="yellow" />
                            <span className="text-sm">Yellow</span>
                          </button>
                          <button
                            onClick={() => handleUpdateClientHealth(client.id, 'red')}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2"
                          >
                            <HealthBadge status="red" />
                            <span className="text-sm">Red</span>
                          </button>
                          {client.manual_health_status && (
                            <>
                              <div className="border-t border-gray-200 my-1"></div>
                              <button
                                onClick={() => handleUpdateClientHealth(client.id, null)}
                                className="w-full px-4 py-2 text-left hover:bg-gray-50 text-sm text-gray-600"
                              >
                                Clear override (use system)
                              </button>
                            </>
                          )}
                          <div className="border-t border-gray-200 my-1"></div>
                          <button
                            onClick={() => setEditingHealthForClient(null)}
                            className="w-full px-4 py-2 text-left hover:bg-gray-50 text-sm text-gray-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingHealthForClient(client.id);
                          }}
                          className="cursor-pointer hover:opacity-75 transition-opacity"
                        >
                          {client.manual_health_status || client.system_health_status ? (
                            <div className="flex items-center gap-2">
                              <HealthBadge
                                status={client.manual_health_status || client.system_health_status!}
                                showScore
                                score={client.system_health_score || undefined}
                              />
                              {client.manual_health_status && (
                                <span className="text-xs text-gray-500 italic">manual</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-400 text-sm">No data</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td
                      className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 cursor-pointer"
                      onClick={() => setSelectedClient(client)}
                    >
                      {client.openProjectsCount}
                    </td>
                    <td
                      className="px-6 py-4 whitespace-nowrap cursor-pointer"
                      onClick={() => setSelectedClient(client)}
                    >
                      {client.overdueTasksCount > 0 ? (
                        <span className="text-red-700 font-medium">{client.overdueTasksCount}</span>
                      ) : (
                        <span className="text-gray-400">0</span>
                      )}
                    </td>
                    <td
                      className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 cursor-pointer"
                      onClick={() => setSelectedClient(client)}
                    >
                      {client.nextCall
                        ? new Date(client.nextCall.start_time).toLocaleDateString()
                        : 'None scheduled'}
                    </td>
                    {!isMergeMode && (
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingClient(client);
                            }}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                            title="Edit client"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteClient(client.id, client.name);
                            }}
                            className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
                            title="Delete client"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                  {isExpanded && (
                    <tr key={`${client.id}-projects`}>
                      <td colSpan={isMergeMode ? 8 : 8} className="px-6 py-4 bg-gray-50">
                        {clientProjects.length === 0 ? (
                          <div className="text-sm text-gray-500 text-center py-4">
                            No projects for this client
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="text-xs font-semibold text-gray-700 uppercase tracking-wider mb-3">
                              Projects ({clientProjects.length})
                            </div>
                            {clientProjects.map((project) => (
                              <div
                                key={project.id}
                                className="bg-white border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition-colors group"
                              >
                                <div className="flex items-start justify-between gap-4">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-3 mb-1">
                                      <h4 className="font-medium text-gray-900">{project.name}</h4>
                                      <HealthBadge
                                        status={project.manual_health_status || project.system_health_status || 'green'}
                                        showScore
                                        score={project.system_health_score || undefined}
                                      />
                                    </div>
                                    {project.description && (
                                      <p className="text-sm text-gray-600 mb-2">{project.description}</p>
                                    )}
                                    <div className="flex items-center gap-4 text-xs text-gray-500">
                                      <span className="px-2 py-1 bg-gray-100 rounded">
                                        {project.status.replace(/_/g, ' ')}
                                      </span>
                                      {project.start_date && (
                                        <span>Started: {new Date(project.start_date).toLocaleDateString()}</span>
                                      )}
                                      {project.target_end_date && (
                                        <span>Target: {new Date(project.target_end_date).toLocaleDateString()}</span>
                                      )}
                                    </div>
                                    <div className="mt-2 flex items-center gap-2">
                                      <label className="text-xs font-medium text-gray-600">Assigned to:</label>
                                      <select
                                        value={project.client_id || ''}
                                        onChange={(e) => handleUpdateProjectClient(project.id, e.target.value || null)}
                                        onClick={(e) => e.stopPropagation()}
                                        className="text-xs px-2 py-1 border border-gray-300 rounded-lg bg-white text-gray-700 hover:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
                                      >
                                        <option value="">No client</option>
                                        {clients.map((c) => (
                                          <option key={c.id} value={c.id}>
                                            {c.name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>
                                  <button
                                    onClick={() => {
                                      setSelectedClient(client);
                                    }}
                                    className="text-blue-600 hover:text-blue-800 text-sm font-medium whitespace-nowrap flex-shrink-0"
                                  >
                                    View Details →
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
          </tbody>
        </table>
            </div>
          </div>
        </div>
      </div>

      {showNewClientModal && (
        <NewClientModal
          onClose={() => setShowNewClientModal(false)}
          onCreate={handleCreateClient}
        />
      )}

      {editingClient && (
        <EditClientModal
          client={editingClient}
          onClose={() => setEditingClient(null)}
          onUpdate={handleUpdateClient}
        />
      )}

      {showMergeModal && (
        <MergeClientsModal
          clients={clients.filter(c => selectedClientsForMerge.has(c.id))}
          allProjects={allProjects}
          onClose={() => setShowMergeModal(false)}
          onMerge={async () => {
            setShowMergeModal(false);
            setIsMergeMode(false);
            setSelectedClientsForMerge(new Set());
            await loadClients();
          }}
        />
      )}
    </div>
  );
}

function ConfigDisplay({ config }: { config: ClientIntegrationConfig | null }) {
  if (!config) {
    return <p className="text-gray-500">No integration configuration set up yet.</p>;
  }

  return (
    <div className="grid grid-cols-2 gap-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">HubSpot Company ID</label>
        <p className="text-gray-900">{config.hubspot_company_id || '-'}</p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">GHL Location ID</label>
        <p className="text-gray-900">{config.ghl_location_id || '-'}</p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Calendar Keyword</label>
        <p className="text-gray-900">{config.calendar_keyword || '-'}</p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">ZoomInfo Account</label>
        <p className="text-gray-900">{config.zoom_info_account_name || '-'}</p>
      </div>
    </div>
  );
}

function ConfigEditor({
  config,
  onSave,
  onCancel,
}: {
  config: ClientIntegrationConfig | null;
  onSave: (updates: Partial<ClientIntegrationConfig>) => void;
  onCancel: () => void;
}) {
  const [formData, setFormData] = useState({
    hubspot_company_id: config?.hubspot_company_id || '',
    ghl_location_id: config?.ghl_location_id || '',
    calendar_keyword: config?.calendar_keyword || '',
    zoom_info_account_name: config?.zoom_info_account_name || '',
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">HubSpot Company ID</label>
          <input
            type="text"
            value={formData.hubspot_company_id}
            onChange={(e) => setFormData({ ...formData, hubspot_company_id: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">GHL Location ID</label>
          <input
            type="text"
            value={formData.ghl_location_id}
            onChange={(e) => setFormData({ ...formData, ghl_location_id: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Calendar Keyword</label>
          <input
            type="text"
            value={formData.calendar_keyword}
            onChange={(e) => setFormData({ ...formData, calendar_keyword: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">ZoomInfo Account Name</label>
          <input
            type="text"
            value={formData.zoom_info_account_name}
            onChange={(e) => setFormData({ ...formData, zoom_info_account_name: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>
      <div className="flex gap-3">
        <button
          type="submit"
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function NewClientModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (data: any) => void;
}) {
  const [formData, setFormData] = useState({
    name: '',
    internal_code: '',
    primary_contact_name: '',
    primary_contact_email: '',
    notes: '',
    status: 'ACTIVE',
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onCreate(formData);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-semibold text-gray-900">New Client</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Client Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Acme Inc."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Internal Code</label>
            <input
              type="text"
              value={formData.internal_code}
              onChange={(e) => setFormData({ ...formData, internal_code: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="ACME"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Primary Contact Name</label>
              <input
                type="text"
                value={formData.primary_contact_name}
                onChange={(e) => setFormData({ ...formData, primary_contact_name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="John Doe"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Primary Contact Email</label>
              <input
                type="email"
                value={formData.primary_contact_email}
                onChange={(e) => setFormData({ ...formData, primary_contact_email: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="john@acme.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Additional notes about this client..."
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Create Client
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

function NewProjectModal({
  onClose,
  onCreate,
  users,
}: {
  onClose: () => void;
  onCreate: (data: any) => void;
  users: User[];
}) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    status: 'OPEN',
    health: 'GREEN',
    start_date: '',
    target_end_date: '',
    owner_user_id: '',
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    console.log('Form submitted with data:', formData);
    const dataToSend = {
      ...formData,
      owner_user_id: formData.owner_user_id || null,
      start_date: formData.start_date || null,
      target_end_date: formData.target_end_date || null,
    };
    console.log('Calling onCreate with:', dataToSend);
    onCreate(dataToSend);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-semibold text-gray-900">New Project</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Project Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Q1 Marketing Campaign"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Project description..."
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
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
                <option value="WAITING_ON_CLIENT">Waiting on Client</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Health</label>
              <select
                value={formData.health}
                onChange={(e) => setFormData({ ...formData, health: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="GREEN">Green</option>
                <option value="YELLOW">Yellow</option>
                <option value="RED">Red</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={formData.start_date}
                onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Target End Date</label>
              <input
                type="date"
                value={formData.target_end_date}
                onChange={(e) => setFormData({ ...formData, target_end_date: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Project Owner</label>
            <select
              value={formData.owner_user_id}
              onChange={(e) => setFormData({ ...formData, owner_user_id: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">No owner assigned</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Create Project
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

function NewTaskModal({
  clientId,
  projects,
  onClose,
  onCreate,
}: {
  clientId: string;
  projects: Project[];
  onClose: () => void;
  onCreate: (data: any) => void;
}) {
  const [formData, setFormData] = useState({
    client_id: clientId,
    project_id: '',
    title: '',
    description: '',
    status: 'OPEN',
    priority: 'MEDIUM',
    source: 'MANUAL',
    due_date: '',
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onCreate({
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
          <h2 className="text-xl sm:text-2xl font-semibold text-gray-900">New Task</h2>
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

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Project</label>
            <select
              value={formData.project_id}
              onChange={(e) => setFormData({ ...formData, project_id: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">No project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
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
              Create Task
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

function EditClientModal({
  client,
  onClose,
  onUpdate,
}: {
  client: Client;
  onClose: () => void;
  onUpdate: (clientId: string, updates: Partial<Client>) => void;
}) {
  const [formData, setFormData] = useState({
    name: client.name,
    internal_code: client.internal_code || '',
    primary_contact_name: client.primary_contact_name || '',
    primary_contact_email: client.primary_contact_email || '',
    notes: client.notes || '',
    status: client.status,
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onUpdate(client.id, formData);
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-4 sm:p-6 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-semibold text-gray-900">Edit Client</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Client Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Acme Inc."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Internal Code</label>
            <input
              type="text"
              value={formData.internal_code}
              onChange={(e) => setFormData({ ...formData, internal_code: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="ACME"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Primary Contact Name</label>
              <input
                type="text"
                value={formData.primary_contact_name}
                onChange={(e) => setFormData({ ...formData, primary_contact_name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="John Doe"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Primary Contact Email</label>
              <input
                type="email"
                value={formData.primary_contact_email}
                onChange={(e) => setFormData({ ...formData, primary_contact_email: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="john@acme.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Additional notes about this client..."
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Save Changes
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

function MergeClientsModal({
  clients,
  allProjects,
  onClose,
  onMerge,
}: {
  clients: ClientWithStats[];
  allProjects: Project[];
  onClose: () => void;
  onMerge: () => void;
}) {
  const [primaryClientId, setPrimaryClientId] = useState<string>(clients[0]?.id || '');
  const [merging, setMerging] = useState(false);

  const getTotals = () => {
    const projects = allProjects.filter(p => clients.some(c => c.id === p.client_id));
    return {
      projects: projects.length,
      openProjects: clients.reduce((sum, c) => sum + c.openProjectsCount, 0),
      overdueTasks: clients.reduce((sum, c) => sum + c.overdueTasksCount, 0),
    };
  };

  const handleMerge = async () => {
    if (!primaryClientId) {
      alert('Please select a primary client');
      return;
    }

    const primaryClient = clients.find(c => c.id === primaryClientId);
    const clientsToMerge = clients.filter(c => c.id !== primaryClientId);

    const confirmMessage = `Are you sure you want to merge ${clientsToMerge.length} client(s) into "${primaryClient?.name}"?\n\nThis will:\n- Transfer all projects, tasks, calls, and integration configs\n- Delete the merged clients\n\nThis action cannot be undone.`;

    if (!confirm(confirmMessage)) {
      return;
    }

    setMerging(true);

    try {
      for (const client of clientsToMerge) {
        await supabase.from('projects').update({ client_id: primaryClientId }).eq('client_id', client.id);
        await supabase.from('tasks').update({ client_id: primaryClientId }).eq('client_id', client.id);
        await supabase.from('calls').update({ client_id: primaryClientId }).eq('client_id', client.id);
        await supabase.from('avoma_calls').update({ client_id: primaryClientId }).eq('client_id', client.id);

        const { data: existingConfig } = await supabase
          .from('client_integration_configs')
          .select('*')
          .eq('client_id', primaryClientId)
          .maybeSingle();

        if (existingConfig) {
          await supabase.from('client_integration_configs').delete().eq('client_id', client.id);
        } else {
          await supabase.from('client_integration_configs').update({ client_id: primaryClientId }).eq('client_id', client.id);
        }

        await supabase.from('clients').delete().eq('id', client.id);
      }

      alert(`Successfully merged ${clientsToMerge.length} client(s) into "${primaryClient?.name}"`);
      onMerge();
    } catch (error) {
      console.error('Error merging clients:', error);
      alert('Failed to merge clients. Please try again.');
    } finally {
      setMerging(false);
    }
  };

  const totals = getTotals();

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <GitMerge className="w-6 h-6 text-blue-600" />
            <h2 className="text-2xl font-semibold text-gray-900">Merge Clients</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-medium text-gray-900 mb-2">What will be merged:</h3>
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <div className="text-gray-600">Total Projects</div>
                <div className="text-2xl font-bold text-gray-900">{totals.projects}</div>
              </div>
              <div>
                <div className="text-gray-600">Open Projects</div>
                <div className="text-2xl font-bold text-gray-900">{totals.openProjects}</div>
              </div>
              <div>
                <div className="text-gray-600">Overdue Tasks</div>
                <div className="text-2xl font-bold text-red-600">{totals.overdueTasks}</div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Select Primary Client <span className="text-red-500">*</span>
            </label>
            <p className="text-sm text-gray-500 mb-3">
              All data from other clients will be transferred to this client. The other clients will be deleted.
            </p>
            <div className="space-y-2">
              {clients.map((client) => (
                <label
                  key={client.id}
                  className={`flex items-center p-4 border-2 rounded-lg cursor-pointer transition-all ${
                    primaryClientId === client.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="primaryClient"
                    value={client.id}
                    checked={primaryClientId === client.id}
                    onChange={(e) => setPrimaryClientId(e.target.value)}
                    className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                  />
                  <div className="ml-3 flex-1">
                    <div className="font-medium text-gray-900">{client.name}</div>
                    {client.internal_code && (
                      <div className="text-sm text-gray-500">Code: {client.internal_code}</div>
                    )}
                    {client.external_id && (
                      <div className="text-xs text-gray-400">Asana ID: {client.external_id}</div>
                    )}
                  </div>
                  <div className="text-sm text-gray-600">
                    {client.openProjectsCount} projects • {client.overdueTasksCount} overdue
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
              <div className="text-sm text-amber-800">
                <strong>Warning:</strong> This action cannot be undone. All projects, tasks, calls, and integration configurations will be transferred to the primary client, and the other clients will be permanently deleted.
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={merging}
              className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleMerge}
              disabled={merging || !primaryClientId}
              className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {merging ? (
                <>
                  <span className="animate-spin">⏳</span>
                  <span>Merging...</span>
                </>
              ) : (
                <>
                  <GitMerge className="w-4 h-4" />
                  <span>Merge Clients</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
