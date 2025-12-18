/*
  # Create Task Inbox Table

  1. New Tables
    - `task_inbox`
      - `id` (uuid, primary key) - Unique identifier for inbox task
      - `user_id` (uuid, foreign key) - Links to auth.users for row-level security
      - `source` (text) - Source of the task (currently only "slack")
      - `title` (text) - Task title (first 80 chars of message)
      - `description` (text) - Full message content
      - `slack_channel` (text, nullable) - Slack channel ID
      - `slack_message_ts` (text, nullable) - Slack message timestamp
      - `created_by_slack_user` (text, nullable) - Slack user ID
      - `status` (text) - Status: "unmapped", "pending", "assigned"
      - `mapped_client_id` (uuid, nullable, foreign key) - Maps to clients table
      - `mapped_project_id` (uuid, nullable, foreign key) - Maps to projects table
      - `priority` (text) - Priority: "none", "low", "medium", "high"
      - `due_date` (date, nullable) - Optional due date
      - `notes` (text, nullable) - Additional notes
      - `created_at` (timestamptz) - When the inbox item was created
      - `updated_at` (timestamptz) - Last update timestamp

  2. Security
    - Enable RLS on `task_inbox` table
    - Add policies for authenticated users to manage their own inbox tasks

  3. Indexes
    - Index on user_id for efficient querying
    - Index on status for filtering
    - Index on created_at for sorting
*/

-- Create task_inbox table
CREATE TABLE IF NOT EXISTS task_inbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'slack',
  title text NOT NULL,
  description text,
  slack_channel text,
  slack_message_ts text,
  created_by_slack_user text,
  status text NOT NULL DEFAULT 'unmapped' CHECK (status IN ('unmapped', 'pending', 'assigned')),
  mapped_client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  mapped_project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  priority text NOT NULL DEFAULT 'none' CHECK (priority IN ('none', 'low', 'medium', 'high')),
  due_date date,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE task_inbox ENABLE ROW LEVEL SECURITY;

-- Create policies for authenticated users
CREATE POLICY "Users can view own inbox tasks"
  ON task_inbox FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own inbox tasks"
  ON task_inbox FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own inbox tasks"
  ON task_inbox FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own inbox tasks"
  ON task_inbox FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_task_inbox_user_id ON task_inbox(user_id);
CREATE INDEX IF NOT EXISTS idx_task_inbox_status ON task_inbox(status);
CREATE INDEX IF NOT EXISTS idx_task_inbox_created_at ON task_inbox(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_task_inbox_slack_message ON task_inbox(slack_channel, slack_message_ts);
