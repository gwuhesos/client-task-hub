import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import {
  FileText,
  Users,
  Folder,
  CheckSquare,
  Phone,
  TrendingUp,
  AlertCircle,
  Calendar,
  Download,
  Printer,
} from 'lucide-react';
import { HealthBadge } from '../components/HealthBadge';

type Client = Database['public']['Tables']['clients']['Row'];
type Project = Database['public']['Tables']['projects']['Row'];
type Task = Database['public']['Tables']['tasks']['Row'];
type Call = Database['public']['Tables']['calls']['Row'];

interface ReportData {
  clients: Client[];
  projects: Project[];
  tasks: Task[];
  calls: Call[];
}

export default function Reports() {
  const [data, setData] = useState<ReportData>({
    clients: [],
    projects: [],
    tasks: [],
    calls: [],
  });
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');

  useEffect(() => {
    fetchReportData();
  }, [dateRange]);

  async function fetchReportData() {
    setLoading(true);
    try {
      const [clientsRes, projectsRes, tasksRes, callsRes] = await Promise.all([
        supabase.from('clients').select('*'),
        supabase.from('projects').select('*'),
        supabase.from('tasks').select('*'),
        supabase.from('calls').select('*'),
      ]);

      setData({
        clients: clientsRes.data || [],
        projects: projectsRes.data || [],
        tasks: tasksRes.data || [],
        calls: callsRes.data || [],
      });
    } catch (error) {
      console.error('Error fetching report data:', error);
    } finally {
      setLoading(false);
    }
  }

  function handleExport() {
    window.print();
  }

  const getTaskStats = () => {
    const now = new Date();
    const overdue = data.tasks.filter(
      (t) => t.due_date && new Date(t.due_date) < now && t.status !== 'COMPLETED'
    ).length;
    const dueSoon = data.tasks.filter((t) => {
      if (!t.due_date || t.status === 'COMPLETED') return false;
      const dueDate = new Date(t.due_date);
      const diff = dueDate.getTime() - now.getTime();
      const days = diff / (1000 * 60 * 60 * 24);
      return days > 0 && days <= 7;
    }).length;

    return { overdue, dueSoon };
  };

  const getProjectHealthBreakdown = () => {
    const breakdown = { green: 0, yellow: 0, red: 0 };
    data.projects.forEach((project) => {
      const health = project.manual_health_status || project.system_health_status;
      if (health) {
        breakdown[health]++;
      }
    });
    return breakdown;
  };

  const getClientStatusBreakdown = () => {
    return {
      ACTIVE: data.clients.filter((c) => c.status === 'ACTIVE').length,
      PAUSED: data.clients.filter((c) => c.status === 'PAUSED').length,
      INACTIVE: data.clients.filter((c) => c.status === 'INACTIVE').length,
    };
  };

  const getTaskStatusBreakdown = () => {
    return {
      OPEN: data.tasks.filter((t) => t.status === 'OPEN').length,
      IN_PROGRESS: data.tasks.filter((t) => t.status === 'IN_PROGRESS').length,
      ON_HOLD: data.tasks.filter((t) => t.status === 'ON_HOLD').length,
      COMPLETED: data.tasks.filter((t) => t.status === 'COMPLETED').length,
    };
  };

  const getTaskPriorityBreakdown = () => {
    return {
      CRITICAL: data.tasks.filter((t) => t.priority === 'CRITICAL').length,
      HIGH: data.tasks.filter((t) => t.priority === 'HIGH').length,
      MEDIUM: data.tasks.filter((t) => t.priority === 'MEDIUM').length,
      LOW: data.tasks.filter((t) => t.priority === 'LOW').length,
    };
  };

  const getUpcomingCalls = () => {
    const now = new Date();
    return data.calls
      .filter((call) => new Date(call.start_time) > now)
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
      .slice(0, 5);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading report data...</div>
      </div>
    );
  }

  const taskStats = getTaskStats();
  const projectHealth = getProjectHealthBreakdown();
  const clientStatus = getClientStatusBreakdown();
  const taskStatus = getTaskStatusBreakdown();
  const taskPriority = getTaskPriorityBreakdown();
  const upcomingCalls = getUpcomingCalls();

  const renderBarChart = (
    items: { label: string; value: number; color: string; maxValue: number }[]
  ) => {
    const max = Math.max(...items.map((i) => i.value), 1);
    return (
      <div className="space-y-4">
        {items.map((item) => (
          <div key={item.label}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">{item.label}</span>
              <span className="text-sm font-bold text-gray-900">{item.value}</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${(item.value / max) * 100}%`,
                  backgroundColor: item.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderDonutChart = (
    items: { label: string; value: number; color: string }[]
  ) => {
    const total = items.reduce((sum, item) => sum + item.value, 0);
    if (total === 0) {
      return (
        <div className="flex items-center justify-center h-48 text-gray-400">
          No data available
        </div>
      );
    }

    let accumulatedPercentage = 0;
    const segments = items.map((item) => {
      const percentage = (item.value / total) * 100;
      const segment = {
        ...item,
        percentage,
        startAngle: accumulatedPercentage * 3.6,
        endAngle: (accumulatedPercentage + percentage) * 3.6,
      };
      accumulatedPercentage += percentage;
      return segment;
    });

    return (
      <div className="flex items-center gap-8">
        <div className="relative w-40 h-40">
          <svg viewBox="0 0 100 100" className="transform -rotate-90">
            {segments.map((segment, idx) => {
              const radius = 40;
              const circumference = 2 * Math.PI * radius;
              const dashArray = (segment.percentage / 100) * circumference;
              const dashOffset = -(accumulatedPercentage - segment.percentage) / 100 * circumference;

              return (
                <circle
                  key={idx}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth="20"
                  strokeDasharray={`${dashArray} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-500"
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <div className="text-2xl font-bold text-gray-900">{total}</div>
              <div className="text-xs text-gray-500">Total</div>
            </div>
          </div>
        </div>
        <div className="flex-1 space-y-2">
          {items.map((item) => (
            <div key={item.label} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-sm text-gray-700">{item.label}</span>
              </div>
              <span className="text-sm font-semibold text-gray-900">{item.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 1cm;
          }

          body {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          .print-header {
            display: block !important;
            margin-bottom: 1rem;
            padding-bottom: 0.75rem;
            border-bottom: 2px solid #3b82f6;
          }

          .print-header h1 {
            font-size: 1.5rem !important;
          }

          .print-header p {
            font-size: 0.875rem !important;
          }

          .print-page-break {
            page-break-before: always;
          }

          .print-avoid-break {
            page-break-inside: avoid;
          }

          .space-y-6 > * + * {
            margin-top: 1rem !important;
          }

          .gap-6 {
            gap: 0.75rem !important;
          }

          .p-6 {
            padding: 0.75rem !important;
          }

          .mb-6 {
            margin-bottom: 0.5rem !important;
          }

          h3 {
            font-size: 0.875rem !important;
          }

          .text-3xl {
            font-size: 1.5rem !important;
          }

          .text-sm {
            font-size: 0.75rem !important;
          }

          svg {
            max-width: 120px !important;
            max-height: 120px !important;
          }

          .space-y-4 > * + * {
            margin-top: 0.5rem !important;
          }
        }
      `}</style>

      <div className="space-y-6">
        <div className="hidden print:block print-header">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Selworthy Command Center</h1>
              <p className="text-lg text-gray-600 mt-1">Performance Report</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-500">Generated</p>
              <p className="text-sm font-medium text-gray-900">
                {new Date().toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between print:hidden">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
            <p className="mt-1 text-sm text-gray-500">
              Visual analytics and insights
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Download className="w-4 h-4" />
              Export PDF
            </button>
          </div>
        </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 print:grid-cols-4 print-avoid-break">
        <div className="bg-white rounded-lg border border-gray-200 p-6 print-avoid-break">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Clients</p>
              <p className="mt-2 text-3xl font-bold text-gray-900">{data.clients.length}</p>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <Users className="w-6 h-6 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Projects</p>
              <p className="mt-2 text-3xl font-bold text-gray-900">{data.projects.length}</p>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <Folder className="w-6 h-6 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Tasks</p>
              <p className="mt-2 text-3xl font-bold text-gray-900">{data.tasks.length}</p>
            </div>
            <div className="p-3 bg-purple-50 rounded-lg">
              <CheckSquare className="w-6 h-6 text-purple-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Calls</p>
              <p className="mt-2 text-3xl font-bold text-gray-900">{data.calls.length}</p>
            </div>
            <div className="p-3 bg-orange-50 rounded-lg">
              <Phone className="w-6 h-6 text-orange-600" />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:grid-cols-2 print-avoid-break">
        <div className="bg-white rounded-lg border border-gray-200 p-6 print-avoid-break">
          <h3 className="text-lg font-semibold text-gray-900 mb-6 flex items-center gap-2">
            <TrendingUp className="w-5 h-5" />
            Project Health Overview
          </h3>
          {renderBarChart([
            {
              label: 'Healthy Projects',
              value: projectHealth.green,
              color: '#10b981',
              maxValue: data.projects.length,
            },
            {
              label: 'At Risk Projects',
              value: projectHealth.yellow,
              color: '#f59e0b',
              maxValue: data.projects.length,
            },
            {
              label: 'Unhealthy Projects',
              value: projectHealth.red,
              color: '#ef4444',
              maxValue: data.projects.length,
            },
          ])}
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6 print-avoid-break">
          <h3 className="text-lg font-semibold text-gray-900 mb-6 flex items-center gap-2">
            <AlertCircle className="w-5 h-5" />
            Task Alerts
          </h3>
          {renderBarChart([
            {
              label: 'Overdue Tasks',
              value: taskStats.overdue,
              color: '#ef4444',
              maxValue: data.tasks.length,
            },
            {
              label: 'Due This Week',
              value: taskStats.dueSoon,
              color: '#f97316',
              maxValue: data.tasks.length,
            },
            {
              label: 'On Track',
              value: data.tasks.length - taskStats.overdue - taskStats.dueSoon,
              color: '#10b981',
              maxValue: data.tasks.length,
            },
          ])}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print:grid-cols-3">
        <div className="bg-white rounded-lg border border-gray-200 p-6 print-avoid-break">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Client Status</h3>
          {renderDonutChart([
            { label: 'Active', value: clientStatus.ACTIVE, color: '#10b981' },
            { label: 'Paused', value: clientStatus.PAUSED, color: '#f59e0b' },
            { label: 'Inactive', value: clientStatus.INACTIVE, color: '#6b7280' },
          ])}
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6 print-avoid-break">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Task Status</h3>
          {renderDonutChart([
            { label: 'Open', value: taskStatus.OPEN, color: '#3b82f6' },
            { label: 'In Progress', value: taskStatus.IN_PROGRESS, color: '#8b5cf6' },
            { label: 'On Hold', value: taskStatus.ON_HOLD, color: '#6b7280' },
            { label: 'Completed', value: taskStatus.COMPLETED, color: '#10b981' },
          ])}
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-6 print-avoid-break">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Task Priority</h3>
          {renderDonutChart([
            { label: 'Critical', value: taskPriority.CRITICAL, color: '#ef4444' },
            { label: 'High', value: taskPriority.HIGH, color: '#f97316' },
            { label: 'Medium', value: taskPriority.MEDIUM, color: '#3b82f6' },
            { label: 'Low', value: taskPriority.LOW, color: '#6b7280' },
          ])}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-6 print-avoid-break">
        <h3 className="text-lg font-semibold text-gray-900 mb-6 flex items-center gap-2">
          <Calendar className="w-5 h-5" />
          Upcoming Calls Timeline
        </h3>
        {upcomingCalls.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-gray-400">
            No upcoming calls scheduled
          </div>
        ) : (
          <div className="space-y-4">
            {upcomingCalls.map((call, index) => {
              const now = new Date();
              const callTime = new Date(call.start_time);
              const diff = callTime.getTime() - now.getTime();
              const hoursUntil = Math.floor(diff / (1000 * 60 * 60));
              const daysUntil = Math.floor(hoursUntil / 24);

              let timeLabel = '';
              if (daysUntil > 0) {
                timeLabel = `In ${daysUntil}d`;
              } else if (hoursUntil > 0) {
                timeLabel = `In ${hoursUntil}h`;
              } else {
                timeLabel = 'Soon';
              }

              return (
                <div key={call.id} className="relative">
                  {index > 0 && (
                    <div className="absolute left-4 -top-4 w-0.5 h-4 bg-gradient-to-b from-blue-200 to-transparent" />
                  )}
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center border-2 border-blue-500">
                      <Phone className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="flex-1 bg-gradient-to-r from-blue-50 to-transparent p-4 rounded-lg border-l-4 border-blue-500">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <p className="text-sm font-semibold text-gray-900">{call.title}</p>
                          {call.description && (
                            <p className="text-xs text-gray-600 mt-1">{call.description}</p>
                          )}
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="px-2 py-1 bg-blue-600 text-white text-xs font-medium rounded">
                            {timeLabel}
                          </div>
                          <p className="text-xs text-gray-600 mt-1">
                            {callTime.toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </p>
                          <p className="text-xs text-gray-500">
                            {callTime.toLocaleTimeString('en-US', {
                              hour: 'numeric',
                              minute: '2-digit',
                              hour12: true,
                            })}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
    </>
  );
}
