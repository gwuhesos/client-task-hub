/*
  # Create Avoma Calls Table

  ## Overview
  Creates the avoma_calls table to store call intelligence data from Avoma webhooks.

  ## New Table: `avoma_calls`
  - `id` (uuid, primary key)
  - `project_id` (uuid, foreign key to projects, nullable)
  - `client_id` (uuid, foreign key to clients, nullable)
  - `avoma_call_id` (text, unique) - External Avoma call identifier
  - `timestamp` (timestamptz) - When the call occurred
  - `sentiment_client` (text) - Client sentiment: positive, neutral, negative
  - `sentiment_team` (text) - Team sentiment
  - `talk_time_client_percentage` (numeric) - % of talk time by client
  - `talk_time_team_percentage` (numeric) - % of talk time by team
  - `risk_flags` (text array) - Detected risk signals
  - `topics` (text array) - Discussion topics
  - `next_steps` (text array) - Action items from call
  - `raw_json` (jsonb) - Complete Avoma webhook payload
  - `created_at` (timestamptz)

  ## Security
  - Enable RLS
  - Allow authenticated users to view, create, and manage calls
*/

-- Create avoma_calls table
CREATE TABLE IF NOT EXISTS avoma_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  avoma_call_id text UNIQUE NOT NULL,
  timestamp timestamptz NOT NULL,
  sentiment_client text,
  sentiment_team text,
  talk_time_client_percentage numeric,
  talk_time_team_percentage numeric,
  risk_flags text[] DEFAULT '{}',
  topics text[] DEFAULT '{}',
  next_steps text[] DEFAULT '{}',
  raw_json jsonb,
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_avoma_calls_project_id ON avoma_calls(project_id);
CREATE INDEX IF NOT EXISTS idx_avoma_calls_client_id ON avoma_calls(client_id);
CREATE INDEX IF NOT EXISTS idx_avoma_calls_timestamp ON avoma_calls(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_avoma_calls_avoma_call_id ON avoma_calls(avoma_call_id);

-- Enable RLS
ALTER TABLE avoma_calls ENABLE ROW LEVEL SECURITY;

-- Avoma calls policies
CREATE POLICY "Users can view all avoma calls"
  ON avoma_calls FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service role can insert avoma calls"
  ON avoma_calls FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Users can update avoma calls"
  ON avoma_calls FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Users can delete avoma calls"
  ON avoma_calls FOR DELETE
  TO authenticated
  USING (true);