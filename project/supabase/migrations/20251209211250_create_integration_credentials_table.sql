/*
  # Create integration credentials table

  1. New Tables
    - `integration_credentials`
      - `id` (uuid, primary key)
      - `integration_name` (text) - Name of the integration (e.g., HUBSPOT, GHL, ASANA)
      - `api_key` (text, nullable) - API key or access token
      - `api_secret` (text, nullable) - API secret if needed
      - `additional_config` (jsonb, nullable) - Additional configuration as JSON
      - `is_active` (boolean) - Whether the integration is active
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)
  
  2. Security
    - Enable RLS on `integration_credentials` table
    - Add policy for authenticated users to read integration credentials
    - Add policy for authenticated users to insert integration credentials
    - Add policy for authenticated users to update integration credentials
    - Add policy for authenticated users to delete integration credentials
*/

CREATE TABLE IF NOT EXISTS integration_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_name text NOT NULL UNIQUE,
  api_key text,
  api_secret text,
  additional_config jsonb DEFAULT '{}'::jsonb,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE integration_credentials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read integration credentials"
  ON integration_credentials FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert integration credentials"
  ON integration_credentials FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update integration credentials"
  ON integration_credentials FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete integration credentials"
  ON integration_credentials FOR DELETE
  TO authenticated
  USING (true);