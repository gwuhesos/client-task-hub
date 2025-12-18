/*
  # Add Client-Level Health and Sentiment Tracking

  1. Changes to `clients` table
    - Add `system_health_score` (integer) - Calculated health score (0-100)
    - Add `system_health_status` (text) - Overall status: green/yellow/red
    - Add `manual_health_status` (text) - Manual override status
    - Add `last_system_health_update` (timestamptz) - Last calculation time
    - Add `avoma_sentiment_score` (integer) - Average sentiment across all calls
    - Add `avoma_risk_score` (integer) - Aggregated risk score
    - Add `avoma_engagement_score` (integer) - Average engagement score
    - Add `avoma_metrics` (jsonb) - Detailed metrics from Avoma calls
    - Add `total_calls` (integer) - Total number of calls with this client
    - Add `last_call_date` (timestamptz) - Date of most recent call
    - Add `avg_talk_time_client` (numeric) - Average client talk time percentage
    - Add `avg_talk_time_team` (numeric) - Average team talk time percentage
  
  2. Purpose
    - Track client health across all their projects
    - Provide aggregated sentiment analysis at client level
    - Enable early warning for at-risk clients
    - Support data-driven client management decisions
*/

DO $$
BEGIN
  -- Add health tracking columns to clients table
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'system_health_score'
  ) THEN
    ALTER TABLE clients ADD COLUMN system_health_score integer DEFAULT 50;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'system_health_status'
  ) THEN
    ALTER TABLE clients ADD COLUMN system_health_status text DEFAULT 'yellow';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'manual_health_status'
  ) THEN
    ALTER TABLE clients ADD COLUMN manual_health_status text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'last_system_health_update'
  ) THEN
    ALTER TABLE clients ADD COLUMN last_system_health_update timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'avoma_sentiment_score'
  ) THEN
    ALTER TABLE clients ADD COLUMN avoma_sentiment_score integer DEFAULT 50;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'avoma_risk_score'
  ) THEN
    ALTER TABLE clients ADD COLUMN avoma_risk_score integer DEFAULT 100;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'avoma_engagement_score'
  ) THEN
    ALTER TABLE clients ADD COLUMN avoma_engagement_score integer DEFAULT 50;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'avoma_metrics'
  ) THEN
    ALTER TABLE clients ADD COLUMN avoma_metrics jsonb DEFAULT '{}'::jsonb;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'total_calls'
  ) THEN
    ALTER TABLE clients ADD COLUMN total_calls integer DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'last_call_date'
  ) THEN
    ALTER TABLE clients ADD COLUMN last_call_date timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'avg_talk_time_client'
  ) THEN
    ALTER TABLE clients ADD COLUMN avg_talk_time_client numeric DEFAULT 50;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'avg_talk_time_team'
  ) THEN
    ALTER TABLE clients ADD COLUMN avg_talk_time_team numeric DEFAULT 50;
  END IF;
END $$;