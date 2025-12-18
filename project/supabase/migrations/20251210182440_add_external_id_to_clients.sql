/*
  # Add external_id to clients table

  1. Changes
    - Add external_id column to clients table
    - Add unique constraint on (user_id, external_id)
  
  2. Purpose
    - Allows syncing portfolios from Asana as clients
    - Prevents duplicate client imports
*/

-- Add external_id column to clients
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'clients' AND column_name = 'external_id'
  ) THEN
    ALTER TABLE clients ADD COLUMN external_id text;
  END IF;
END $$;

-- Add unique constraint for clients (user_id, external_id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'clients_user_id_external_id_unique'
  ) THEN
    ALTER TABLE clients 
    ADD CONSTRAINT clients_user_id_external_id_unique 
    UNIQUE (user_id, external_id);
  END IF;
END $$;