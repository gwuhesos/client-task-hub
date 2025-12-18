/*
  # Add OAuth fields to integration_credentials table

  1. Changes
    - Add `access_token` column for OAuth access tokens
    - Add `refresh_token` column for OAuth refresh tokens  
    - Add `token_expiry` column to track when tokens expire
    - Add `connected_email` column to store the connected account email

  2. Security
    - No changes to RLS policies needed
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'integration_credentials' AND column_name = 'access_token'
  ) THEN
    ALTER TABLE integration_credentials ADD COLUMN access_token text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'integration_credentials' AND column_name = 'refresh_token'
  ) THEN
    ALTER TABLE integration_credentials ADD COLUMN refresh_token text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'integration_credentials' AND column_name = 'token_expiry'
  ) THEN
    ALTER TABLE integration_credentials ADD COLUMN token_expiry timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'integration_credentials' AND column_name = 'connected_email'
  ) THEN
    ALTER TABLE integration_credentials ADD COLUMN connected_email text;
  END IF;
END $$;
