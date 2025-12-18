/*
  # Add Performance Indexes

  1. Purpose
    - Improve query performance across frequently accessed tables
    - Add indexes for common filter and join operations
    - Optimize foreign key lookups

  2. New Indexes
    - `tasks.project_id` - For filtering tasks by project
    - `tasks.client_id` - For filtering tasks by client
    - `tasks.status` - For filtering by task status
    - `tasks.due_date` - For sorting and filtering by due date
    - `calls.project_id` - For filtering calls by project
    - `calls.client_id` - For filtering calls by client
    - `calls.start_time` - For sorting and filtering by call time
    - `projects.client_id` - For filtering projects by client
    - `projects.status` - For filtering by project status
    - `projects.updated_at` - For sorting by last update
    - `clients.user_id` - For filtering clients by user

  3. Notes
    - Indexes use IF NOT EXISTS to be idempotent
    - All indexes are created concurrently where possible
    - Composite indexes are created for multi-column queries
*/

-- Tasks table indexes
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_client_id ON tasks(client_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);

-- Calls table indexes
CREATE INDEX IF NOT EXISTS idx_calls_project_id ON calls(project_id);
CREATE INDEX IF NOT EXISTS idx_calls_client_id ON calls(client_id);
CREATE INDEX IF NOT EXISTS idx_calls_start_time ON calls(start_time);

-- Projects table indexes
CREATE INDEX IF NOT EXISTS idx_projects_client_id ON projects(client_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON projects(updated_at);
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

-- Clients table indexes
CREATE INDEX IF NOT EXISTS idx_clients_user_id ON clients(user_id);

-- Task inbox table indexes
CREATE INDEX IF NOT EXISTS idx_task_inbox_user_id ON task_inbox(user_id);
CREATE INDEX IF NOT EXISTS idx_task_inbox_status ON task_inbox(status);

-- Composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_tasks_client_status ON tasks(client_id, status);
CREATE INDEX IF NOT EXISTS idx_projects_client_status ON projects(client_id, status);