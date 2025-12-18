/*
  # Add Health Tracking System to Projects

  ## Overview
  Adds hybrid health tracking fields to the existing projects table for the Avoma intelligence system.

  ## Changes to `projects` table
  
  **System Health Fields:**
  - `system_health_score` (integer 0-100, nullable)
  - `system_health_status` (enum: green, yellow, red, nullable)
  - `last_system_health_update` (timestamptz, nullable)
  
  **Manual Override Fields:**
  - `manual_health_status` (enum: green, yellow, red, nullable)
  - `manual_health_reason` (text, nullable)
  - `manual_health_updated_by` (uuid, foreign key to auth.users, nullable)
  - `manual_health_updated_at` (timestamptz, nullable)
  
  **Avoma Raw Metrics:**
  - `avoma_sentiment_score` (numeric, nullable)
  - `avoma_risk_score` (numeric, nullable)
  - `avoma_engagement_score` (numeric, nullable)
  - `avoma_metrics` (jsonb, nullable)

  ## Security
  - Existing RLS policies will apply to new columns
*/

-- Create health_status enum type
DO $$ BEGIN
  CREATE TYPE health_status AS ENUM ('green', 'yellow', 'red');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Add system health tracking columns
DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS system_health_score integer CHECK (system_health_score >= 0 AND system_health_score <= 100);
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS system_health_status health_status;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS last_system_health_update timestamptz;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Add manual override columns
DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS manual_health_status health_status;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS manual_health_reason text;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS manual_health_updated_by uuid REFERENCES auth.users(id);
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS manual_health_updated_at timestamptz;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Add Avoma metrics columns
DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS avoma_sentiment_score numeric;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS avoma_risk_score numeric;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS avoma_engagement_score numeric;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE projects ADD COLUMN IF NOT EXISTS avoma_metrics jsonb;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Create indexes for health fields
CREATE INDEX IF NOT EXISTS idx_projects_manual_health ON projects(manual_health_status) WHERE manual_health_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_projects_system_health ON projects(system_health_status) WHERE system_health_status IS NOT NULL;