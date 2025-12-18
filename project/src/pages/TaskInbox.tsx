import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Database } from '../lib/database.types';
import { Inbox, ExternalLink, Edit2, Check, X, Calendar, AlertCircle, MessageSquare } from 'lucide-react';

type TaskInboxItem = Database['public']['Tables']['task_inbox']['Row'];
type Client = Database['public']['Tables']['clients']['Row'];
type Project = Database['public']['Tables']['projects']['Row'];

interface TaskInboxItemWithRelations extends TaskInboxItem {
  client?: Client;
  project?: Project;
}

export default function TaskInbox() {
  const [inboxItems, setInboxItems] = useState<TaskInboxItemWithRelations[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState<TaskInboxItemWithRelations | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    priority: '',
    due_date: '',
    mapped_client_id: '',
    mapped_project_id: '',
    status: '',
    notes: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);

    const [inboxResult, clientsResult, projectsResult] = await Promise.all([
      supabase
        .from('task_inbox')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('clients')
        .select('*')
        .order('name'),
      supabase
        .from('projects')
        .select('*')
        .order('name'),
    ]);

    if (inboxResult.data && clientsResult.data && projectsResult.data) {
      const clientMap = new Map(clientsResult.data.map(c => [c.id, c]));
      const projectMap = new Map(projectsResult.data.map(p => [p.id, p]));

      const itemsWithRelations = inboxResult.data.map(item => ({
        ...item,
        client: item.mapped_client_id ? clientMap.get(item.mapped_client_id) : undefined,
        project: item.mapped_project_id ? projectMap.get(item.mapped_project_id) : undefined,
      }));

      setInboxItems(itemsWithRelations);
      setClients(clientsResult.data);
      setProjects(projectsResult.data);
    }

    setLoading(false);
  };

  const handleSelectItem = (item: TaskInboxItemWithRelations) => {
    setSelectedItem(item);
    setEditForm({
      title: item.title,
      description: item.description || '',
      priority: item.priority,
      due_date: item.due_date || '',
      mapped_client_id: item.mapped_client_id || '',
      mapped_project_id: item.mapped_project_id || '',
      status: item.status,
      notes: item.notes || '',
    });
    setEditMode(false);
  };

  const handleSave = async () => {
    if (!selectedItem) return;

    const { error } = await supabase
      .from('task_inbox')
      .update({
        title: editForm.title,
        description: editForm.description,
        priority: editForm.priority,
        due_date: editForm.due_date || null,
        mapped_client_id: editForm.mapped_client_id || null,
        mapped_project_id: editForm.mapped_project_id || null,
        status: editForm.status,
        notes: editForm.notes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', selectedItem.id);

    if (!error) {
      setEditMode(false);
      await loadData();
      const updatedItem = inboxItems.find(i => i.id === selectedItem.id);
      if (updatedItem) {
        setSelectedItem(updatedItem);
      }
    }
  };

  const handleMarkAsAssigned = async () => {
    if (!selectedItem) return;

    const { error } = await supabase
      .from('task_inbox')
      .update({
        status: 'assigned',
        updated_at: new Date().toISOString(),
      })
      .eq('id', selectedItem.id);

    if (!error) {
      await loadData();
      setSelectedItem(null);
    }
  };

  const handleDelete = async (itemId: string) => {
    if (!confirm('Are you sure you want to delete this task from the inbox?')) return;

    const { error } = await supabase
      .from('task_inbox')
      .delete()
      .eq('id', itemId);

    if (!error) {
      await loadData();
      if (selectedItem?.id === itemId) {
        setSelectedItem(null);
      }
    }
  };

  const getSlackDeepLink = (channel: string, messageTs: string) => {
    const ts = messageTs.replace('.', '');
    return `https://slack.com/app_redirect?channel=${channel}&message_ts=${messageTs}`;
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      unmapped: 'bg-gray-100 text-gray-800',
      pending: 'bg-yellow-100 text-yellow-800',
      assigned: 'bg-green-100 text-green-800',
    };
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status as keyof typeof styles] || styles.unmapped}`}>
        {status.toUpperCase()}
      </span>
    );
  };

  const getPriorityBadge = (priority: string) => {
    const styles = {
      none: 'bg-gray-100 text-gray-700',
      low: 'bg-blue-100 text-blue-700',
      medium: 'bg-orange-100 text-orange-700',
      high: 'bg-red-100 text-red-700',
    };
    return (
      <span className={`px-2 py-1 rounded text-xs font-medium ${styles[priority as keyof typeof styles] || styles.none}`}>
        {priority.toUpperCase()}
      </span>
    );
  };

  const filteredItems = inboxItems.filter(item => {
    if (filterStatus && item.status !== filterStatus) return false;
    return true;
  });

  const availableProjects = projects.filter(p =>
    !editForm.mapped_client_id || p.client_id === editForm.mapped_client_id
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-gray-500">Loading inbox...</div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
          <Inbox className="w-8 h-8 text-blue-600" />
          Task Inbox
        </h1>
        <p className="text-gray-600 mt-1">Manage tasks imported from Slack and other sources</p>
      </div>

      <div className="mb-4 flex items-center gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Filter by Status</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="unmapped">Unmapped</option>
            <option value="pending">Pending</option>
            <option value="assigned">Assigned</option>
          </select>
        </div>

        <div className="ml-auto">
          <div className="text-sm text-gray-600">
            Total: {filteredItems.length} item{filteredItems.length !== 1 ? 's' : ''}
          </div>
        </div>
      </div>

      <div className="flex-1 flex gap-6 overflow-hidden">
        <div className="w-1/2 bg-white rounded-lg shadow overflow-hidden flex flex-col">
          <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Inbox Items</h2>
          </div>
          <div className="flex-1 overflow-y-auto">
            {filteredItems.length === 0 ? (
              <div className="p-12 text-center text-gray-500">
                <Inbox className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                <p>No tasks in inbox</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => handleSelectItem(item)}
                    className={`p-4 hover:bg-gray-50 cursor-pointer transition-colors ${
                      selectedItem?.id === item.id ? 'bg-blue-50 border-l-4 border-blue-600' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <h3 className="font-semibold text-gray-900 flex-1">{item.title}</h3>
                      <div className="flex items-center gap-2 ml-2">
                        {item.source === 'slack' && (
                          <MessageSquare className="w-4 h-4 text-purple-600" />
                        )}
                        {getStatusBadge(item.status)}
                      </div>
                    </div>

                    {item.description && (
                      <p className="text-sm text-gray-600 mb-2 line-clamp-2">{item.description}</p>
                    )}

                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <div className="flex items-center gap-1">
                        {getPriorityBadge(item.priority)}
                      </div>
                      {item.client && (
                        <span className="font-medium text-blue-600">{item.client.name}</span>
                      )}
                      <span>{new Date(item.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="w-1/2 bg-white rounded-lg shadow overflow-hidden flex flex-col">
          <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Task Details</h2>
            {selectedItem && (
              <div className="flex items-center gap-2">
                {editMode ? (
                  <>
                    <button
                      onClick={handleSave}
                      className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center gap-1"
                    >
                      <Check className="w-4 h-4" />
                      Save
                    </button>
                    <button
                      onClick={() => setEditMode(false)}
                      className="px-3 py-1 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300 flex items-center gap-1"
                    >
                      <X className="w-4 h-4" />
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => setEditMode(true)}
                      className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 flex items-center gap-1"
                    >
                      <Edit2 className="w-4 h-4" />
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(selectedItem.id)}
                      className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {!selectedItem ? (
              <div className="flex items-center justify-center h-full text-gray-500">
                <div className="text-center">
                  <AlertCircle className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                  <p>Select a task to view details</p>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Title</label>
                  {editMode ? (
                    <input
                      type="text"
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <p className="text-gray-900">{selectedItem.title}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                  {editMode ? (
                    <textarea
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                      rows={4}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <p className="text-gray-700 whitespace-pre-wrap">{selectedItem.description || 'No description'}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
                    {editMode ? (
                      <select
                        value={editForm.priority}
                        onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="none">None</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    ) : (
                      <div>{getPriorityBadge(selectedItem.priority)}</div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                    {editMode ? (
                      <select
                        value={editForm.status}
                        onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="unmapped">Unmapped</option>
                        <option value="pending">Pending</option>
                        <option value="assigned">Assigned</option>
                      </select>
                    ) : (
                      <div>{getStatusBadge(selectedItem.status)}</div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Calendar className="w-4 h-4 inline mr-1" />
                    Due Date
                  </label>
                  {editMode ? (
                    <input
                      type="date"
                      value={editForm.due_date}
                      onChange={(e) => setEditForm({ ...editForm, due_date: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  ) : (
                    <p className="text-gray-700">
                      {selectedItem.due_date
                        ? new Date(selectedItem.due_date).toLocaleDateString()
                        : 'No due date set'}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Client</label>
                  {editMode ? (
                    <select
                      value={editForm.mapped_client_id}
                      onChange={(e) => {
                        setEditForm({
                          ...editForm,
                          mapped_client_id: e.target.value,
                          mapped_project_id: '',
                        });
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Select a client...</option>
                      {clients.map(client => (
                        <option key={client.id} value={client.id}>{client.name}</option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-gray-700">
                      {selectedItem.client?.name || 'Not mapped'}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Project</label>
                  {editMode ? (
                    <select
                      value={editForm.mapped_project_id}
                      onChange={(e) => setEditForm({ ...editForm, mapped_project_id: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      disabled={!editForm.mapped_client_id}
                    >
                      <option value="">Select a project...</option>
                      {availableProjects.map(project => (
                        <option key={project.id} value={project.id}>{project.name}</option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-gray-700">
                      {selectedItem.project?.name || 'Not mapped'}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
                  {editMode ? (
                    <textarea
                      value={editForm.notes}
                      onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                      rows={3}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Add any additional notes..."
                    />
                  ) : (
                    <p className="text-gray-700 whitespace-pre-wrap">{selectedItem.notes || 'No notes'}</p>
                  )}
                </div>

                {selectedItem.slack_channel && selectedItem.slack_message_ts && (
                  <div className="pt-4 border-t border-gray-200">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Slack Message</label>
                    <a
                      href={getSlackDeepLink(selectedItem.slack_channel, selectedItem.slack_message_ts)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-blue-600 hover:text-blue-700"
                    >
                      <MessageSquare className="w-4 h-4" />
                      View original message in Slack
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                )}

                {!editMode && selectedItem.status !== 'assigned' && (
                  <div className="pt-4 border-t border-gray-200">
                    <button
                      onClick={handleMarkAsAssigned}
                      disabled={!selectedItem.mapped_client_id || !selectedItem.mapped_project_id}
                      className="w-full px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-300 disabled:cursor-not-allowed font-medium flex items-center justify-center gap-2"
                    >
                      <Check className="w-5 h-5" />
                      Mark as Assigned
                    </button>
                    {(!selectedItem.mapped_client_id || !selectedItem.mapped_project_id) && (
                      <p className="text-sm text-orange-600 mt-2 text-center">
                        Please map to a client and project first
                      </p>
                    )}
                  </div>
                )}

                <div className="pt-4 border-t border-gray-200 text-xs text-gray-500">
                  <div>Created: {new Date(selectedItem.created_at).toLocaleString()}</div>
                  <div>Updated: {new Date(selectedItem.updated_at).toLocaleString()}</div>
                  {selectedItem.created_by_slack_user && (
                    <div>Slack User: {selectedItem.created_by_slack_user}</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
