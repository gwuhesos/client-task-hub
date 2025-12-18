/*
  # Add user_id to clients table

  1. Changes
    - Add `user_id` column to `clients` table
    - Set user_id for existing clients to the first user in auth.users
    - Make user_id NOT NULL after backfilling
    - Add foreign key constraint to auth.users
    - Update RLS policies to filter by user_id
  
  2. Security
    - Update RLS policies to ensure users can only see their own clients
*/

-- Add user_id column (nullable initially for backfill)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'clients' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE clients ADD COLUMN user_id uuid REFERENCES auth.users(id);
  END IF;
END $$;

-- Backfill existing clients with the first user
UPDATE clients 
SET user_id = (SELECT id FROM auth.users LIMIT 1)
WHERE user_id IS NULL;

-- Make user_id NOT NULL
ALTER TABLE clients ALTER COLUMN user_id SET NOT NULL;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view all clients" ON clients;
DROP POLICY IF EXISTS "Users can insert clients" ON clients;
DROP POLICY IF EXISTS "Users can update all clients" ON clients;
DROP POLICY IF EXISTS "Users can delete clients" ON clients;

-- Create new policies that filter by user_id
CREATE POLICY "Users can view own clients"
  ON clients FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own clients"
  ON clients FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own clients"
  ON clients FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own clients"
  ON clients FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);