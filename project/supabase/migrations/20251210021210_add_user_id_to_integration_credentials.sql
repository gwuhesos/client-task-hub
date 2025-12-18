/*
  # Add user_id to integration_credentials table

  1. Changes
    - Add `user_id` column to link credentials to specific users
    - Remove UNIQUE constraint on `integration_name` alone
    - Add compound UNIQUE constraint on (user_id, integration_name)
    - Update RLS policies to filter by user_id
  
  2. Security
    - Users can only access their own integration credentials
    - Each user can have one credential per integration type
*/

-- Add user_id column
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'integration_credentials' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE integration_credentials ADD COLUMN user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Remove old unique constraint on integration_name if it exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'integration_credentials_integration_name_key'
  ) THEN
    ALTER TABLE integration_credentials DROP CONSTRAINT integration_credentials_integration_name_key;
  END IF;
END $$;

-- Add compound unique constraint for user_id and integration_name
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'integration_credentials_user_integration_key'
  ) THEN
    ALTER TABLE integration_credentials
      ADD CONSTRAINT integration_credentials_user_integration_key
      UNIQUE (user_id, integration_name);
  END IF;
END $$;

-- Drop old policies
DROP POLICY IF EXISTS "Authenticated users can read integration credentials" ON integration_credentials;
DROP POLICY IF EXISTS "Authenticated users can insert integration credentials" ON integration_credentials;
DROP POLICY IF EXISTS "Authenticated users can update integration credentials" ON integration_credentials;
DROP POLICY IF EXISTS "Authenticated users can delete integration credentials" ON integration_credentials;

-- Create new policies that check user_id
CREATE POLICY "Users can read own integration credentials"
  ON integration_credentials FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own integration credentials"
  ON integration_credentials FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own integration credentials"
  ON integration_credentials FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own integration credentials"
  ON integration_credentials FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
