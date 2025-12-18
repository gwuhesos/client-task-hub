import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import { Phone, AlertTriangle, TrendingUp, TrendingDown, MapPin, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { CallDetails } from '../components/CallDetails';

type AvomaCall = Database['public']['Tables']['avoma_calls']['Row'];
type Client = Database['public']['Tables']['clients']['Row'];
type Project = Database['public']['Tables']['projects']['Row'];

interface AvomaCallWithDetails extends AvomaCall {
  client: Client | null;
  project: Project | null;
}

export default function CallHistory() {
  const [calls, setCalls] = useState<AvomaCallWithDetails[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedCall, setSelectedCall] = useState<AvomaCallWithDetails | null>(null);
  const [showRawJson, setShowRawJson] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'mapped' | 'unmapped'>('all');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);

    const [callsResult, clientsResult, projectsResult] = await Promise.all([
      supabase.from('avoma_calls').select('*').order('timestamp', { ascending: false }),
      supabase.from('clients').select('*'),
      supabase.from('projects').select('*'),
    ]);

    if (callsResult.data && clientsResult.data && projectsResult.data) {
      const clientMap = new Map(clientsResult.data.map(c => [c.id, c]));
      const projectMap = new Map(projectsResult.data.map(p => [p.id, p]));

      const callsWithDetails: AvomaCallWithDetails[] = callsResult.data.map(call => ({
        ...call,
        client: call.client_id ? clientMap.get(call.client_id) || null : null,
        project: call.project_id ? projectMap.get(call.project_id) || null : null,
      }));

      setCalls(callsWithDetails);
      setClients(clientsResult.data);
      setProjects(projectsResult.data);
    }

    setLoading(false);
  };

  const handleMapClient = async (callId: string, clientId: string | null) => {
    const { error } = await supabase
      .from('avoma_calls')
      .update({ client_id: clientId })
      .eq('id', callId);

    if (!error) {
      await loadData();
    }
  };

  const handleMapProject = async (callId: string, projectId: string | null) => {
    const { error } = await supabase
      .from('avoma_calls')
      .update({ project_id: projectId })
      .eq('id', callId);

    if (!error) {
      await loadData();
    }
  };

  const getSentimentBadge = (sentiment?: string) => {
    if (!sentiment) return null;
    const styles = {
      positive: 'bg-green-100 text-green-700 border-green-300',
      neutral: 'bg-gray-100 text-gray-700 border-gray-300',
      negative: 'bg-red-100 text-red-700 border-red-300',
    };
    const Icon = sentiment === 'positive' ? TrendingUp : sentiment === 'negative' ? TrendingDown : null;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium border flex items-center gap-1 ${styles[sentiment as keyof typeof styles]}`}>
        {Icon && <Icon className="w-3 h-3" />}
        {sentiment}
      </span>
    );
  };

  const filteredCalls = calls.filter(call => {
    if (filter === 'mapped') return call.client_id || call.project_id;
    if (filter === 'unmapped') return !call.client_id && !call.project_id;
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-gray-500">Loading Avoma calls...</div>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Call History</h1>
            <p className="text-gray-600 mt-1">View and manage imported Avoma call recordings</p>
          </div>
          <button
            onClick={loadData}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            All ({calls.length})
          </button>
          <button
            onClick={() => setFilter('mapped')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === 'mapped'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Mapped ({calls.filter(c => c.client_id || c.project_id).length})
          </button>
          <button
            onClick={() => setFilter('unmapped')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              filter === 'unmapped'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            Unmapped ({calls.filter(c => !c.client_id && !c.project_id).length})
          </button>
        </div>
      </div>

      {filteredCalls.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <Phone className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No Avoma Calls Found</h3>
          <p className="text-gray-600">Import calls from Avoma to see them here</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredCalls.map((call) => (
            <div key={call.id} className="bg-white rounded-lg shadow border border-gray-200 overflow-hidden">
              <div className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <Phone className="w-5 h-5 text-gray-400" />
                      <h3 className="text-lg font-semibold text-gray-900">
                        {call.raw_json?.subject || `Call ${call.avoma_call_id}`}
                      </h3>
                      {getSentimentBadge(call.sentiment_client)}
                    </div>
                    <p className="text-sm text-gray-600">
                      {new Date(call.timestamp).toLocaleString('en-US', {
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedCall(call)}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                  >
                    View Details
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-6 mb-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-2">
                      <MapPin className="w-3 h-3 inline mr-1" />
                      Mapped to Client
                    </label>
                    <select
                      value={call.client_id || ''}
                      onChange={(e) => handleMapClient(call.id, e.target.value || null)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                    >
                      <option value="">No client mapped</option>
                      {clients.map(client => (
                        <option key={client.id} value={client.id}>
                          {client.name} {client.internal_code ? `(${client.internal_code})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-2">
                      <MapPin className="w-3 h-3 inline mr-1" />
                      Mapped to Project
                    </label>
                    <select
                      value={call.project_id || ''}
                      onChange={(e) => handleMapProject(call.id, e.target.value || null)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                      disabled={!call.client_id}
                    >
                      <option value="">No project mapped</option>
                      {call.client_id && projects
                        .filter(p => p.client_id === call.client_id)
                        .map(project => (
                          <option key={project.id} value={project.id}>
                            {project.name}
                          </option>
                        ))}
                    </select>
                    {!call.client_id && (
                      <p className="text-xs text-gray-500 mt-1">Map to a client first</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-xs text-gray-600 mb-1">Client Sentiment</div>
                    <div className="font-semibold text-gray-900 capitalize">{call.sentiment_client || 'N/A'}</div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-xs text-gray-600 mb-1">Client Talk Time</div>
                    <div className="font-semibold text-gray-900">{call.talk_time_client_percentage || 0}%</div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-xs text-gray-600 mb-1">Risk Flags</div>
                    <div className="font-semibold text-gray-900">
                      {call.risk_flags && call.risk_flags.length > 0 ? call.risk_flags.length : 0}
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-xs text-gray-600 mb-1">Topics</div>
                    <div className="font-semibold text-gray-900">
                      {call.topics && call.topics.length > 0 ? call.topics.length : 0}
                    </div>
                  </div>
                </div>

                {call.risk_flags && call.risk_flags.length > 0 && (
                  <div className="mb-4">
                    <div className="flex items-center gap-2 mb-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span className="text-sm font-medium text-gray-700">Risk Flags</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {call.risk_flags.map((risk, index) => (
                        <span
                          key={index}
                          className="px-2 py-1 bg-amber-50 text-amber-700 rounded text-xs font-medium border border-amber-200"
                        >
                          {risk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {call.topics && call.topics.length > 0 && (
                  <div className="mb-4">
                    <div className="text-sm font-medium text-gray-700 mb-2">Topics Discussed</div>
                    <div className="flex flex-wrap gap-2">
                      {call.topics.slice(0, 8).map((topic, index) => (
                        <span
                          key={index}
                          className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs font-medium border border-blue-200"
                        >
                          {topic}
                        </span>
                      ))}
                      {call.topics.length > 8 && (
                        <span className="px-2 py-1 bg-gray-50 text-gray-600 rounded text-xs">
                          +{call.topics.length - 8} more
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="border-t border-gray-200 pt-4">
                  <button
                    onClick={() => setShowRawJson(showRawJson === call.id ? null : call.id)}
                    className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
                  >
                    {showRawJson === call.id ? (
                      <>
                        <EyeOff className="w-4 h-4" />
                        Hide Raw Data
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" />
                        Show Raw Data
                      </>
                    )}
                  </button>
                  {showRawJson === call.id && (
                    <div className="mt-3 bg-gray-900 rounded-lg p-4 overflow-auto max-h-96">
                      <pre className="text-xs text-green-400 font-mono">
                        {JSON.stringify(call.raw_json, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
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
