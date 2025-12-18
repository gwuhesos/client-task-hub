import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Database, HealthStatus } from '../lib/database.types';
import { HealthBadge } from '../components/HealthBadge';
import {
  ArrowLeft,
  Activity,
  BarChart3,
  FileText,
  Save,
  X,
  TrendingUp,
  AlertTriangle,
  MessageSquare,
  Clock,
  CheckSquare,
  Plus,
  Edit2,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

type Project = Database['public']['Tables']['projects']['Row'];
type AvomaCall = Database['public']['Tables']['avoma_calls']['Row'];
type Task = Database['public']['Tables']['tasks']['Row'];
type Client = Database['public']['Tables']['clients']['Row'];

interface ProjectDetailProps {
  projectId: string;
  onBack?: () => void;
}

export function ProjectDetail({ projectId, onBack }: ProjectDetailProps) {
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [avomaCalls, setAvomaCalls] = useState<AvomaCall[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'health' | 'insights' | 'tasks'>('overview');
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showOverride, setShowOverride] = useState(false);
  const [overrideStatus, setOverrideStatus] = useState<HealthStatus | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchProjectData();
  }, [projectId]);

  async function fetchProjectData() {
    try {
      const [projectRes, callsRes, tasksRes] = await Promise.all([
        supabase.from('projects').select('*').eq('id', projectId).single(),
        supabase
          .from('avoma_calls')
          .select('*')
          .eq('project_id', projectId)
          .order('timestamp', { ascending: false }),
        supabase
          .from('tasks')
          .select('*')
          .eq('project_id', projectId)
          .order('due_date', { ascending: true }),
      ]);

      if (projectRes.error) throw projectRes.error;
      setProject(projectRes.data);
      setAvomaCalls(callsRes.data || []);
      setTasks(tasksRes.data || []);

      if (projectRes.data.client_id) {
        const clientRes = await supabase
          .from('clients')
          .select('*')
          .eq('id', projectRes.data.client_id)
          .single();
        if (!clientRes.error) {
          setClient(clientRes.data);
        }
      }

      if (projectRes.data.manual_health_status) {
        setShowOverride(true);
        setOverrideStatus(projectRes.data.manual_health_status);
        setOverrideReason(projectRes.data.manual_health_reason || '');
      }
    } catch (error) {
      console.error('Error fetching project:', error);
    } finally {
      setLoading(false);
    }
  }

  async function saveHealthOverride() {
    if (!project) return;

    setSaving(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/update-project-health`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
          },
          body: JSON.stringify({
            projectId: project.id,
            manualHealthStatus: showOverride ? overrideStatus : null,
            manualHealthReason: showOverride ? overrideReason : null,
          }),
        }
      );

      if (!response.ok) throw new Error('Failed to update health status');

      await fetchProjectData();
    } catch (error) {
      console.error('Error updating health:', error);
      alert('Failed to update health status');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTask(taskData: any) {
    if (!project || !client) return;

    try {
      const { error } = await supabase.from('tasks').insert({
        ...taskData,
        project_id: project.id,
        client_id: client.id,
      });

      if (error) throw error;

      setShowTaskModal(false);
      await fetchProjectData();
    } catch (error) {
      console.error('Error creating task:', error);
      alert('Failed to create task');
    }
  }

  async function handleUpdateTask(taskId: string, taskData: any) {
    try {
      const { error } = await supabase
        .from('tasks')
        .update({
          ...taskData,
          updated_at: new Date().toISOString(),
        })
        .eq('id', taskId);

      if (error) throw error;

      setEditingTask(null);
      await fetchProjectData();
    } catch (error) {
      console.error('Error updating task:', error);
      alert('Failed to update task');
    }
  }

  async function handleDeleteTask(taskId: string, taskTitle: string) {
    if (!confirm(`Are you sure you want to delete "${taskTitle}"?`)) {
      return;
    }

    try {
      const { error } = await supabase.from('tasks').delete().eq('id', taskId);

      if (error) throw error;

      await fetchProjectData();
    } catch (error) {
      console.error('Error deleting task:', error);
      alert('Failed to delete task');
    }
  }

  function isOverdue(dueDate: string | null) {
    if (!dueDate) return false;
    return new Date(dueDate) < new Date();
  }

  function getDisplayHealthStatus() {
    return project?.manual_health_status || project?.system_health_status;
  }

  function getSentimentData() {
    return avomaCalls.slice(0, 5).reverse().map((call) => ({
      timestamp: new Date(call.timestamp).toLocaleDateString(),
      sentiment: call.sentiment_client,
    }));
  }

  function getAllRiskFlags() {
    const flags = new Map<string, number>();
    avomaCalls.forEach((call) => {
      call.risk_flags.forEach((flag) => {
        flags.set(flag, (flags.get(flag) || 0) + 1);
      });
    });
    return Array.from(flags.entries())
      .map(([flag, count]) => ({ flag, count }))
      .sort((a, b) => b.count - a.count);
  }

  function getAllTopics() {
    const topics = new Map<string, number>();
    avomaCalls.forEach((call) => {
      call.topics.forEach((topic) => {
        topics.set(topic, (topics.get(topic) || 0) + 1);
      });
    });
    return Array.from(topics.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }

  if (loading || !project) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading project...</div>
      </div>
    );
  }

  const displayHealth = getDisplayHealthStatus();
  const isOverridden = !!project.manual_health_status;

  return (
    <div className="space-y-6">
      {onBack && (
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Projects
        </button>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{project.name}</h1>
            {project.description && (
              <p className="mt-1 text-gray-600">{project.description}</p>
            )}
            <div className="flex items-center gap-3 mt-3">
              <HealthBadge status={displayHealth} isOverridden={isOverridden} />
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800 capitalize">
                {project.status.toLowerCase().replace('_', ' ')}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="border-b border-gray-200">
        <nav className="flex gap-6">
          <button
            onClick={() => setActiveTab('overview')}
            className={`pb-3 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'overview'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Overview
            </div>
          </button>
          <button
            onClick={() => setActiveTab('tasks')}
            className={`pb-3 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'tasks'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4" />
              Tasks ({tasks.length})
            </div>
          </button>
          <button
            onClick={() => setActiveTab('health')}
            className={`pb-3 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'health'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4" />
              Health
            </div>
          </button>
          <button
            onClick={() => setActiveTab('insights')}
            className={`pb-3 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === 'insights'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4" />
              Avoma Insights
            </div>
          </button>
        </nav>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Project Details</h3>
            <dl className="space-y-3">
              <div>
                <dt className="text-sm text-gray-500">Status</dt>
                <dd className="mt-1 text-sm font-medium text-gray-900 capitalize">
                  {project.status.toLowerCase().replace('_', ' ')}
                </dd>
              </div>
              {project.start_date && (
                <div>
                  <dt className="text-sm text-gray-500">Start Date</dt>
                  <dd className="mt-1 text-sm font-medium text-gray-900">
                    {new Date(project.start_date).toLocaleDateString()}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-sm text-gray-500">Total Calls</dt>
                <dd className="mt-1 text-sm font-medium text-gray-900">
                  {avomaCalls.length}
                </dd>
              </div>
            </dl>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Recent Activity</h3>
            <div className="space-y-3">
              {avomaCalls.slice(0, 5).map((call) => (
                <div key={call.id} className="flex items-start gap-3">
                  <MessageSquare className="w-4 h-4 text-gray-400 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-900">Avoma Call</p>
                    <p className="text-xs text-gray-500">
                      {new Date(call.timestamp).toLocaleDateString()} at{' '}
                      {new Date(call.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              ))}
              {avomaCalls.length === 0 && (
                <p className="text-sm text-gray-500">No calls recorded yet</p>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">Project Tasks</h3>
            <button
              onClick={() => setShowTaskModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Task
            </button>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            {tasks.length === 0 ? (
              <div className="text-center py-12">
                <CheckSquare className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-sm font-medium text-gray-900 mb-1">No tasks yet</h3>
                <p className="text-sm text-gray-500 mb-4">Get started by creating a task for this project.</p>
                <button
                  onClick={() => setShowTaskModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Create First Task
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Task
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Source
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Priority
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Due Date
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {tasks.map((task) => (
                      <tr key={task.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="text-sm font-medium text-gray-900">{task.title}</div>
                          {task.description && (
                            <div className="text-sm text-gray-500 truncate max-w-md">{task.description}</div>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            task.source === 'ASANA' ? 'bg-pink-100 text-pink-700' :
                            task.source === 'HUBSPOT' ? 'bg-orange-100 text-orange-700' :
                            task.source === 'GHL' ? 'bg-green-100 text-green-700' :
                            'bg-emerald-100 text-emerald-700'
                          }`}>
                            {task.source}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            task.status === 'OPEN' ? 'bg-blue-100 text-blue-800' :
                            task.status === 'IN_PROGRESS' ? 'bg-purple-100 text-purple-800' :
                            task.status === 'ON_HOLD' ? 'bg-gray-100 text-gray-800' :
                            'bg-green-100 text-green-800'
                          }`}>
                            {task.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {task.priority && (
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              task.priority === 'LOW' ? 'bg-gray-100 text-gray-700' :
                              task.priority === 'MEDIUM' ? 'bg-blue-100 text-blue-700' :
                              task.priority === 'HIGH' ? 'bg-orange-100 text-orange-700' :
                              'bg-red-100 text-red-700'
                            }`}>
                              {task.priority}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {task.due_date ? (
                            <div className="flex items-center gap-2">
                              {isOverdue(task.due_date) && (
                                <AlertCircle className="w-4 h-4 text-red-500" />
                              )}
                              <span className={isOverdue(task.due_date) ? 'text-red-700 font-medium text-sm' : 'text-gray-900 text-sm'}>
                                {new Date(task.due_date).toLocaleDateString()}
                              </span>
                            </div>
                          ) : (
                            <span className="text-gray-400 text-sm">-</span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setEditingTask(task)}
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                              title="Edit task"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteTask(task.id, task.title)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
                              title="Delete task"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'health' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Overall Health</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="mb-4">
                  <div className="text-sm text-gray-500 mb-2">Display Status</div>
                  <HealthBadge status={displayHealth} size="lg" isOverridden={isOverridden} />
                </div>
                {project.system_health_score !== null && (
                  <div className="mb-4">
                    <div className="text-sm text-gray-500 mb-2">System Score</div>
                    <div className="text-3xl font-bold text-gray-900">
                      {project.system_health_score}
                      <span className="text-lg text-gray-500">/100</span>
                    </div>
                    {project.last_system_health_update && (
                      <div className="text-xs text-gray-500 mt-1">
                        Last updated: {new Date(project.last_system_health_update).toLocaleString()}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showOverride}
                      onChange={(e) => setShowOverride(e.target.checked)}
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Manual Override</span>
                  </label>
                </div>

                {showOverride && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Override Status
                      </label>
                      <div className="flex gap-2">
                        {(['green', 'yellow', 'red'] as HealthStatus[]).map((status) => (
                          <button
                            key={status}
                            onClick={() => setOverrideStatus(status)}
                            className={`flex-1 py-2 px-4 rounded-lg border-2 transition-colors ${
                              overrideStatus === status
                                ? 'border-blue-600 bg-blue-50'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                          >
                            <HealthBadge status={status} showIcon={false} size="sm" />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Reason
                      </label>
                      <textarea
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        rows={3}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Explain why you're overriding the system score..."
                      />
                    </div>

                    <button
                      onClick={saveHealthOverride}
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      {saving ? 'Saving...' : 'Save Override'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {project.avoma_metrics && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="font-semibold text-gray-900 mb-4">Health Factors</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <div className="text-sm text-gray-500 mb-2">Sentiment Score</div>
                  <div className="text-2xl font-bold text-gray-900">
                    {project.avoma_sentiment_score?.toFixed(1) || 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-gray-500 mb-2">Risk Score</div>
                  <div className="text-2xl font-bold text-gray-900">
                    {project.avoma_risk_score?.toFixed(1) || 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-gray-500 mb-2">Engagement Score</div>
                  <div className="text-2xl font-bold text-gray-900">
                    {project.avoma_engagement_score?.toFixed(1) || 'N/A'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'insights' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <TrendingUp className="w-5 h-5" />
              Sentiment Trend
            </h3>
            <div className="space-y-2">
              {getSentimentData().map((data, idx) => (
                <div key={idx} className="flex items-center gap-4">
                  <div className="text-sm text-gray-600 w-24">{data.timestamp}</div>
                  <div className="flex-1">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${
                        data.sentiment === 'positive'
                          ? 'bg-green-100 text-green-800'
                          : data.sentiment === 'negative'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-gray-100 text-gray-800'
                      }`}
                    >
                      {data.sentiment || 'Unknown'}
                    </span>
                  </div>
                </div>
              ))}
              {avomaCalls.length === 0 && (
                <p className="text-sm text-gray-500">No sentiment data available</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              Risk Flags
            </h3>
            <div className="space-y-2">
              {getAllRiskFlags().map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-200"
                >
                  <span className="text-sm font-medium text-red-900">{item.flag}</span>
                  <span className="text-sm text-red-700">
                    {item.count} occurrence{item.count !== 1 ? 's' : ''}
                  </span>
                </div>
              ))}
              {getAllRiskFlags().length === 0 && (
                <p className="text-sm text-gray-500">No risk flags detected</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4">Topic Breakdown</h3>
            <div className="flex flex-wrap gap-2">
              {getAllTopics().map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-full text-sm font-medium border border-blue-200"
                >
                  {item.topic}
                  <span className="text-xs bg-blue-200 px-1.5 py-0.5 rounded-full">
                    {item.count}
                  </span>
                </span>
              ))}
              {getAllTopics().length === 0 && (
                <p className="text-sm text-gray-500">No topics available</p>
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Talk Time Distribution
            </h3>
            <div className="space-y-4">
              {avomaCalls.slice(0, 5).map((call) => (
                <div key={call.id}>
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="text-gray-600">
                      {new Date(call.timestamp).toLocaleDateString()}
                    </span>
                    <span className="text-gray-900 font-medium">
                      Client: {call.talk_time_client_percentage?.toFixed(0) || 0}% | Team:{' '}
                      {call.talk_time_team_percentage?.toFixed(0) || 0}%
                    </span>
                  </div>
                  <div className="flex gap-1 h-2 rounded-full overflow-hidden bg-gray-100">
                    <div
                      className="bg-blue-600"
                      style={{
                        width: `${call.talk_time_client_percentage || 0}%`,
                      }}
                    />
                    <div
                      className="bg-green-600"
                      style={{
                        width: `${call.talk_time_team_percentage || 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
              {avomaCalls.length === 0 && (
                <p className="text-sm text-gray-500">No talk time data available</p>
              )}
            </div>
          </div>
        </div>
      )}

      {showTaskModal && (
        <TaskModal
          projectId={project.id}
          clientId={client?.id || ''}
          onClose={() => setShowTaskModal(false)}
          onSave={handleCreateTask}
        />
      )}

      {editingTask && (
        <TaskModal
          projectId={project.id}
          clientId={client?.id || ''}
          task={editingTask}
          onClose={() => setEditingTask(null)}
          onSave={(data) => handleUpdateTask(editingTask.id, data)}
        />
      )}
    </div>
  );
}

function TaskModal({
  projectId,
  clientId,
  task,
  onClose,
  onSave,
}: {
  projectId: string;
  clientId: string;
  task?: Task;
  onClose: () => void;
  onSave: (data: any) => void;
}) {
  const [formData, setFormData] = useState({
    title: task?.title || '',
    description: task?.description || '',
    status: task?.status || 'OPEN',
    priority: task?.priority || 'MEDIUM',
    source: task?.source || 'SHEETS',
    due_date: task?.due_date ? new Date(task.due_date).toISOString().split('T')[0] : '',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...formData,
      due_date: formData.due_date || null,
      priority: formData.priority || null,
    });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-2xl font-semibold text-gray-900">{task ? 'Edit Task' : 'New Task'}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Source</label>
              <select
                value={formData.source}
                onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={!!task}
              >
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
