/*
  # Add unique constraints for external IDs

  1. Changes
    - Add unique constraint on projects (user_id, external_id)
    - Add unique constraint on tasks (user_id, external_id)
  
  2. Purpose
    - Prevents duplicate imports from external systems
    - Enables upsert operations to update existing records
*/

-- Add unique constraint for projects
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'projects_user_id_external_id_unique'
  ) THEN
    ALTER TABLE projects 
    ADD CONSTRAINT projects_user_id_external_id_unique 
    UNIQUE (user_id, external_id);
  END IF;
END $$;

-- Add unique constraint for tasks
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'tasks_user_id_external_id_unique'
  ) THEN
    ALTER TABLE tasks 
    ADD CONSTRAINT tasks_user_id_external_id_unique 
    UNIQUE (user_id, external_id);
  END IF;
END $$;