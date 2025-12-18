/*
  # Add User ID and External ID Columns for Multi-User Support

  1. Changes
    - Add user_id column to projects table with foreign key to auth.users
    - Add external_id column to projects table for tracking external system references
    - Add user_id column to tasks table with foreign key to auth.users
    - Set user_id to NOT NULL after populating existing records
    - Add unique constraints on (user_id, external_id) for both tables

  2. Notes
    - Populates user_id from client relationship for existing records
    - External IDs enable upsert operations when syncing from external systems like Asana
*/

-- Add user_id column to projects table
ALTER TABLE projects ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id);

-- Add external_id column to projects table
ALTER TABLE projects ADD COLUMN IF NOT EXISTS external_id text;

-- Add user_id column to tasks table
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id);

-- Populate user_id for existing projects from their client's user_id
UPDATE projects p
SET user_id = c.user_id
FROM clients c
WHERE p.client_id = c.id AND p.user_id IS NULL;

-- Populate user_id for existing tasks from their client's user_id
UPDATE tasks t
SET user_id = c.user_id
FROM clients c
WHERE t.client_id = c.id AND t.user_id IS NULL;

-- Make user_id NOT NULL after populating
ALTER TABLE projects ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE tasks ALTER COLUMN user_id SET NOT NULL;

-- Create unique constraints for external sync operations
CREATE UNIQUE INDEX IF NOT EXISTS projects_user_external_id_unique 
ON projects(user_id, external_id) 
WHERE external_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS tasks_user_external_id_unique 
ON tasks(user_id, external_id) 
WHERE external_id IS NOT NULL;
