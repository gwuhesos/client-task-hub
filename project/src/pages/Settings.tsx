import { useState, useEffect, FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import { RefreshCw, Plus, X, Edit2, Trash2, Eye, EyeOff, Download, Upload } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

type IntegrationCredential = Database['public']['Tables']['integration_credentials']['Row'];

const INTEGRATION_TYPES = [
  { value: 'HUBSPOT', label: 'HubSpot', description: 'CRM for contacts, deals, and tasks', supportsOAuth: false },
  { value: 'GHL', label: 'GoHighLevel', description: 'Pipeline and opportunity management', supportsOAuth: false },
  { value: 'ASANA', label: 'Asana', description: 'Project and task management', supportsOAuth: true },
  { value: 'SLACK', label: 'Slack', description: 'Team communication and activity feed', supportsOAuth: false },
  { value: 'GOOGLE_SHEETS', label: 'Google Sheets', description: 'Spreadsheet task tracking', supportsOAuth: true },
  { value: 'GOOGLE_CALENDAR', label: 'Google Calendar', description: 'Calendar events and scheduling', supportsOAuth: true },
  { value: 'META_ADS', label: 'Meta Ads', description: 'Facebook and Instagram advertising', supportsOAuth: false },
  { value: 'GOOGLE_ADS', label: 'Google Ads', description: 'Search and display advertising', supportsOAuth: true },
  { value: 'ZOOMINFO', label: 'ZoomInfo', description: 'B2B contact and company intelligence', supportsOAuth: false },
];

export default function Settings() {
  const { user } = useAuth();
  const [credentials, setCredentials] = useState<IntegrationCredential[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCredential, setEditingCredential] = useState<IntegrationCredential | null>(null);
  const [importStartDate, setImportStartDate] = useState('');
  const [importEndDate, setImportEndDate] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState<any>(null);

  useEffect(() => {
    if (user) {
      loadCredentials();
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('success') === 'true') {
      const integration = params.get('integration');
      if (integration) {
        window.history.replaceState({}, '', window.location.pathname);

        if (window.opener) {
          window.close();
        } else {
          loadCredentials();
        }
      }
    }
  }, [user]);

  const loadCredentials = async () => {
    if (!user) return;

    setLoading(true);
    const { data, error } = await supabase
      .from('integration_credentials')
      .select('*')
      .eq('user_id', user.id)
      .order('integration_name');

    if (error) {
      console.error('Error loading credentials:', error);
    } else if (data) {
      setCredentials(data);
    }
    setLoading(false);
  };

  const handleRefreshData = () => {
    alert('Data refresh triggered! In production, this would sync all integrations.');
  };

  const handleImportAvomaCalls = async () => {
    setImporting(true);
    setImportResults(null);

    try {
      const body: any = {};
      if (importStartDate) body.startDate = importStartDate;
      if (importEndDate) body.endDate = importEndDate;
      body.limit = 100;

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/import-avoma-calls`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        }
      );

      const result = await response.json();

      if (response.ok) {
        setImportResults(result.results);
      } else {
        alert(`Error: ${result.error}`);
      }
    } catch (error) {
      console.error('Import error:', error);
      alert('Failed to import Avoma calls. Please try again.');
    } finally {
      setImporting(false);
    }
  };

  const handleDeleteCredential = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete the credentials for ${name}?`)) {
      return;
    }
    const { error } = await supabase.from('integration_credentials').delete().eq('id', id);
    if (!error) {
      await loadCredentials();
    }
  };

  const handleToggleActive = async (credential: IntegrationCredential) => {
    const { error } = await supabase
      .from('integration_credentials')
      .update({ is_active: !credential.is_active })
      .eq('id', credential.id);
    if (!error) {
      await loadCredentials();
    }
  };

  const handleSyncIntegration = async (credential: IntegrationCredential) => {
    if (credential.integration_name === 'GOOGLE_CALENDAR') {
      try {
        const response = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/sync-google-calendar`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
              'Content-Type': 'application/json',
            },
          }
        );

        const result = await response.json();

        if (response.ok) {
          alert(`Success! ${result.message}`);
        } else {
          alert(`Error: ${result.message || result.error}`);
        }
      } catch (error) {
        alert('Failed to sync calendar. Please try again.');
      }
    } else if (credential.integration_name === 'ASANA') {
      try {
        const response = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/sync-asana-tasks`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
              'Content-Type': 'application/json',
            },
          }
        );

        const result = await response.json();

        if (response.ok) {
          console.log('Asana Sync Debug Logs:', result.debugLogs);
          if (result.debugLogs) {
            result.debugLogs.forEach((log: string) => console.log(log));
          }
          const clientsMsg = result.clientsCreated > 0 ? `\nCreated ${result.clientsCreated} new client${result.clientsCreated !== 1 ? 's' : ''}` : '';
          alert(`Success! Imported ${result.tasksImported} tasks and ${result.projectsImported} projects from Asana.${clientsMsg}\n\nCheck the browser console for detailed logs.`);
        } else {
          console.error('Asana sync error:', result);
          alert(`Error: ${result.error}${result.details ? '\n\n' + result.details : ''}`);
        }
      } catch (error) {
        console.error('Failed to sync Asana:', error);
        alert(`Failed to sync Asana: ${error instanceof Error ? error.message : 'Please try again.'}`);
      }
    }
  };

  const getIntegrationLabel = (name: string) => {
    return INTEGRATION_TYPES.find(t => t.value === name)?.label || name;
  };

  const getIntegrationDescription = (name: string) => {
    return INTEGRATION_TYPES.find(t => t.value === name)?.description || '';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-gray-500">Loading settings...</div>
      </div>
    );
  }

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const isOAuthConfigured = googleClientId && googleClientId !== 'your_google_client_id_here';

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600 mt-1">Configure integrations and manage data sync</p>
      </div>

      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">Google OAuth Configuration</h2>
          </div>
          <div className="p-6">
            {!isOAuthConfigured ? (
              <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg space-y-3">
                <p className="text-sm text-yellow-800 font-medium">
                  Google OAuth is not configured yet. Follow these steps to enable Google integrations:
                </p>
                <ol className="text-sm text-yellow-800 space-y-2 ml-4 list-decimal">
                  <li>Go to <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer" className="underline font-medium">Google Cloud Console</a></li>
                  <li>Create or select a project</li>
                  <li>Enable the <strong>Google Calendar API</strong></li>
                  <li>Go to <strong>APIs & Services → Credentials</strong></li>
                  <li>Create <strong>OAuth 2.0 Client ID</strong> (Web application type)</li>
                  <li>Add authorized redirect URI: <code className="bg-yellow-100 px-1 py-0.5 rounded text-xs">{import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-oauth-callback</code></li>
                  <li>Copy your Client ID and Client Secret</li>
                  <li>Open the <code className="bg-yellow-100 px-1 py-0.5 rounded text-xs">.env</code> file in your project root</li>
                  <li>Replace <code className="bg-yellow-100 px-1 py-0.5 rounded text-xs">your_google_client_id_here</code> with your actual Client ID</li>
                  <li>Replace <code className="bg-yellow-100 px-1 py-0.5 rounded text-xs">your_google_client_secret_here</code> with your actual Client Secret</li>
                  <li>Go to <a href={`${import.meta.env.VITE_SUPABASE_URL.replace('https://', 'https://supabase.com/dashboard/project/')}/settings/functions`} target="_blank" rel="noopener noreferrer" className="underline font-medium">Supabase Dashboard → Edge Functions</a></li>
                  <li>Add two secrets: <code className="bg-yellow-100 px-1 py-0.5 rounded text-xs">GOOGLE_CLIENT_ID</code> and <code className="bg-yellow-100 px-1 py-0.5 rounded text-xs">GOOGLE_CLIENT_SECRET</code> with the same values</li>
                  <li>Restart your development server</li>
                </ol>
              </div>
            ) : (
              <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-sm text-green-800">
                  Google OAuth is configured and ready to use. You can now connect Google Calendar, Google Sheets, and Google Ads integrations.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">Integration Credentials</h2>
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              <Plus className="w-5 h-5" />
              Add Integration
            </button>
          </div>
          <div className="p-6">
            {credentials.length === 0 ? (
              <p className="text-center text-gray-500 py-8">
                No integrations configured yet. Click "Add Integration" to get started.
              </p>
            ) : (
              <div className="space-y-3">
                {credentials.map((credential) => (
                  <div
                    key={credential.id}
                    className="flex items-center justify-between p-4 border border-gray-200 rounded-lg"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <h3 className="font-medium text-gray-900">
                          {getIntegrationLabel(credential.integration_name)}
                        </h3>
                        {credential.is_active ? (
                          <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                            Active
                          </span>
                        ) : (
                          <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-medium">
                            Inactive
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-600 mt-1">
                        {getIntegrationDescription(credential.integration_name)}
                      </p>
                      {credential.connected_email && (
                        <p className="text-xs text-gray-500 mt-1">
                          Connected: {credential.connected_email}
                        </p>
                      )}
                      {credential.api_key && !credential.connected_email && (
                        <p className="text-xs text-gray-500 mt-1">
                          API Key: {credential.api_key.substring(0, 20)}...
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {(credential.integration_name === 'GOOGLE_CALENDAR' || credential.integration_name === 'ASANA') && credential.is_active && (
                        <button
                          onClick={() => handleSyncIntegration(credential)}
                          className="p-2 text-green-600 hover:bg-green-50 rounded transition-colors"
                          title="Sync Now"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleToggleActive(credential)}
                        className="p-2 text-gray-600 hover:bg-gray-100 rounded transition-colors"
                        title={credential.is_active ? 'Deactivate' : 'Activate'}
                      >
                        {credential.is_active ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        onClick={() => setEditingCredential(credential)}
                        className="p-2 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        title="Edit"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() =>
                          handleDeleteCredential(
                            credential.id,
                            getIntegrationLabel(credential.integration_name)
                          )
                        }
                        className="p-2 text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">Data Synchronization</h2>
          </div>
          <div className="p-6">
            <p className="text-gray-600 mb-4">
              Manually trigger a data refresh to sync the latest information from all configured integrations.
            </p>
            <button
              onClick={handleRefreshData}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh All Data
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">Avoma Call Import</h2>
          </div>
          <div className="p-6 space-y-4">
            <p className="text-gray-600">
              Import historical calls from Avoma to analyze sentiment, track risk signals, and calculate project health scores automatically.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Start Date (optional)
                </label>
                <input
                  type="date"
                  value={importStartDate}
                  onChange={(e) => setImportStartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  End Date (optional)
                </label>
                <input
                  type="date"
                  value={importEndDate}
                  onChange={(e) => setImportEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800">
                <strong>How it works:</strong> This will fetch up to 100 calls from Avoma, match them to your clients and projects, calculate health scores, and update project health automatically. Leave dates blank to import recent calls.
              </p>
            </div>

            <button
              onClick={handleImportAvomaCalls}
              disabled={importing}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Upload className="w-4 h-4" />
              {importing ? 'Importing...' : 'Import Avoma Calls'}
            </button>

            {importResults && (
              <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                <h3 className="font-semibold text-green-900 mb-2">Import Complete</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <div className="text-green-600 font-medium">Total Calls</div>
                    <div className="text-2xl font-bold text-green-900">{importResults.total}</div>
                  </div>
                  <div>
                    <div className="text-green-600 font-medium">Imported</div>
                    <div className="text-2xl font-bold text-green-900">{importResults.imported}</div>
                  </div>
                  <div>
                    <div className="text-yellow-600 font-medium">Skipped</div>
                    <div className="text-2xl font-bold text-yellow-900">{importResults.skipped}</div>
                  </div>
                  <div>
                    <div className="text-blue-600 font-medium">Projects Updated</div>
                    <div className="text-2xl font-bold text-blue-900">{importResults.updated}</div>
                  </div>
                </div>
                {importResults.errors && importResults.errors.length > 0 && (
                  <div className="mt-3">
                    <div className="text-red-600 font-medium text-sm">Errors:</div>
                    <ul className="text-xs text-red-700 mt-1 space-y-1">
                      {importResults.errors.slice(0, 5).map((error: string, idx: number) => (
                        <li key={idx}>{error}</li>
                      ))}
                      {importResults.errors.length > 5 && (
                        <li>...and {importResults.errors.length - 5} more</li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900">About Integrations</h2>
          </div>
          <div className="p-6">
            <p className="text-sm text-gray-600 mb-3">
              Configure API credentials for each integration to enable data syncing from external systems.
            </p>
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800">
                <strong>Note:</strong> All integrations are read-only. No data will be written back to
                external systems. Your API keys are stored securely in the database.
              </p>
            </div>
          </div>
        </div>
      </div>

      {showAddModal && (
        <IntegrationModal
          userId={user?.id}
          onClose={() => setShowAddModal(false)}
          onSave={async () => {
            setShowAddModal(false);
            await loadCredentials();
          }}
          existingIntegrations={credentials.map(c => c.integration_name)}
        />
      )}

      {editingCredential && (
        <IntegrationModal
          userId={user?.id}
          credential={editingCredential}
          onClose={() => setEditingCredential(null)}
          onSave={async () => {
            setEditingCredential(null);
            await loadCredentials();
          }}
          existingIntegrations={credentials
            .filter(c => c.id !== editingCredential.id)
            .map(c => c.integration_name)}
        />
      )}
    </div>
  );
}

function IntegrationModal({
  userId,
  credential,
  onClose,
  onSave,
  existingIntegrations,
}: {
  userId?: string;
  credential?: IntegrationCredential;
  onClose: () => void;
  onSave: () => void;
  existingIntegrations: string[];
}) {
  const [formData, setFormData] = useState({
    integration_name: credential?.integration_name || '',
    api_key: credential?.api_key || '',
    api_secret: credential?.api_secret || '',
    calendar_id: (credential?.additional_config as any)?.calendar_id || '',
    is_active: credential?.is_active ?? true,
  });

  const availableIntegrations = INTEGRATION_TYPES.filter(
    t => !existingIntegrations.includes(t.value)
  );

  const selectedIntegration = INTEGRATION_TYPES.find(
    t => t.value === formData.integration_name
  );

  const initiateOAuth = () => {
    if (!userId || !formData.integration_name) return;

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;

    if (formData.integration_name === 'ASANA') {
      const asanaClientId = import.meta.env.VITE_ASANA_CLIENT_ID;
      if (!asanaClientId) {
        alert('Asana OAuth is not configured. Please contact your administrator.');
        return;
      }

      const redirectUri = `${supabaseUrl}/functions/v1/asana-oauth-callback`;
      const state = encodeURIComponent(JSON.stringify({
        user_id: userId,
        redirectUrl: window.location.origin + window.location.pathname,
      }));

      const authUrl = `https://app.asana.com/-/oauth_authorize?` +
        `client_id=${asanaClientId}&` +
        `redirect_uri=${encodeURIComponent(redirectUri)}&` +
        `response_type=code&` +
        `state=${state}`;

      const popup = window.open(authUrl, '_blank', 'width=600,height=700');

      const checkPopup = setInterval(() => {
        if (!popup || popup.closed) {
          clearInterval(checkPopup);
          onSave();
        }
      }, 1000);
    } else {
      const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
      if (!clientId) {
        alert('Google OAuth is not configured. Please contact your administrator.');
        return;
      }

      const redirectUri = `${supabaseUrl}/functions/v1/google-oauth-callback`;

      let scope = '';
      if (formData.integration_name === 'GOOGLE_SHEETS') {
        scope = 'https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/userinfo.email';
      } else if (formData.integration_name === 'GOOGLE_CALENDAR') {
        scope = 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/userinfo.email';
      } else if (formData.integration_name === 'GOOGLE_ADS') {
        scope = 'https://www.googleapis.com/auth/adwords https://www.googleapis.com/auth/userinfo.email';
      }

      const state = encodeURIComponent(JSON.stringify({
        userId,
        integrationType: formData.integration_name,
        redirectUrl: window.location.origin + window.location.pathname,
      }));

      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${clientId}&` +
        `redirect_uri=${encodeURIComponent(redirectUri)}&` +
        `response_type=code&` +
        `scope=${encodeURIComponent(scope)}&` +
        `access_type=offline&` +
        `prompt=consent&` +
        `state=${state}`;

      const popup = window.open(authUrl, '_blank', 'width=600,height=700');

      const checkPopup = setInterval(() => {
        if (!popup || popup.closed) {
          clearInterval(checkPopup);
          onSave();
        }
      }, 1000);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const additionalConfig: any = {};
    if (formData.integration_name === 'GOOGLE_CALENDAR' && formData.calendar_id) {
      additionalConfig.calendar_id = formData.calendar_id;
    }

    if (credential) {
      const { error } = await supabase
        .from('integration_credentials')
        .update({
          api_key: formData.api_key || null,
          api_secret: formData.api_secret || null,
          additional_config: Object.keys(additionalConfig).length > 0 ? additionalConfig : null,
          is_active: formData.is_active,
          updated_at: new Date().toISOString(),
        })
        .eq('id', credential.id);
      if (!error) onSave();
    } else {
      const { error } = await supabase.from('integration_credentials').insert({
        integration_name: formData.integration_name,
        api_key: formData.api_key || null,
        api_secret: formData.api_secret || null,
        additional_config: Object.keys(additionalConfig).length > 0 ? additionalConfig : null,
        is_active: formData.is_active,
      });
      if (!error) onSave();
    }
  };

  const isOAuthIntegration = selectedIntegration?.supportsOAuth;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-2xl font-semibold text-gray-900">
            {credential ? 'Edit Integration' : 'Add Integration'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-6 h-6" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Integration Type <span className="text-red-500">*</span>
            </label>
            {credential ? (
              <div className="px-3 py-2 bg-gray-100 border border-gray-300 rounded-md text-gray-700">
                {selectedIntegration?.label || formData.integration_name}
              </div>
            ) : (
              <select
                required
                value={formData.integration_name}
                onChange={(e) =>
                  setFormData({ ...formData, integration_name: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select an integration</option>
                {availableIntegrations.map((integration) => (
                  <option key={integration.value} value={integration.value}>
                    {integration.label}
                  </option>
                ))}
              </select>
            )}
            {selectedIntegration && (
              <p className="text-sm text-gray-600 mt-1">{selectedIntegration.description}</p>
            )}
          </div>

          {isOAuthIntegration && !credential ? (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800 mb-3">
                This integration uses OAuth for secure authentication. Click the button below to connect your {formData.integration_name === 'ASANA' ? 'Asana' : 'Google'} account.
              </p>
              <button
                type="button"
                onClick={initiateOAuth}
                disabled={!formData.integration_name}
                className="w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                Connect with {formData.integration_name === 'ASANA' ? 'Asana' : 'Google'}
              </button>
            </div>
          ) : !isOAuthIntegration ? (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">API Key</label>
                <input
                  type="text"
                  value={formData.api_key}
                  onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter your API key"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  API Secret (optional)
                </label>
                <input
                  type="password"
                  value={formData.api_secret}
                  onChange={(e) => setFormData({ ...formData, api_secret: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter your API secret if required"
                />
              </div>

              {formData.integration_name === 'GOOGLE_CALENDAR' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Calendar ID (optional)
                  </label>
                  <input
                    type="text"
                    value={formData.calendar_id}
                    onChange={(e) => setFormData({ ...formData, calendar_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="primary or your-calendar-id@group.calendar.google.com"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Leave blank to use your primary calendar
                  </p>
                </div>
              )}
            </>
          ) : null}

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is_active"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
            />
            <label htmlFor="is_active" className="text-sm font-medium text-gray-700">
              Active (enable this integration)
            </label>
          </div>

          {isOAuthIntegration && credential && (
            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
              <p className="text-sm text-green-800">
                Connected via OAuth. To reconnect, delete this integration and add it again.
              </p>
            </div>
          )}

          <div className="flex gap-3 pt-4">
            {!isOAuthIntegration && (
              <button
                type="submit"
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                {credential ? 'Update Integration' : 'Add Integration'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
            >
              {isOAuthIntegration && !credential ? 'Cancel' : 'Close'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
