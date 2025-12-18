/*
  # Add unique constraint to calls table

  1. Changes
    - Add unique constraint on (external_id, source) to prevent duplicate calendar events
    - This enables upsert operations for syncing external calendar data
  
  2. Notes
    - Uses IF NOT EXISTS to safely apply in case constraint already exists
    - Required for the Google Calendar sync function to properly update existing events
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'calls_external_id_source_key'
  ) THEN
    ALTER TABLE calls 
    ADD CONSTRAINT calls_external_id_source_key 
    UNIQUE (external_id, source);
  END IF;
END $$;