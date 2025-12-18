/*
  # Update RLS Policies for Direct User ID Access

  1. Changes
    - Drop existing RLS policies for projects and tasks
    - Create new policies using user_id column for direct access control
    - Simplifies policy logic and improves performance

  2. Security
    - Users can only access their own projects and tasks
    - All CRUD operations restricted by user_id
*/

-- Drop existing policies for projects
DROP POLICY IF EXISTS "Users can view projects for their clients" ON projects;
DROP POLICY IF EXISTS "Users can create projects for their clients" ON projects;
DROP POLICY IF EXISTS "Users can update projects for their clients" ON projects;
DROP POLICY IF EXISTS "Users can delete projects for their clients" ON projects;

-- Create new policies for projects using user_id
CREATE POLICY "Users can view own projects"
  ON projects FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own projects"
  ON projects FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects"
  ON projects FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects"
  ON projects FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Drop existing policies for tasks
DROP POLICY IF EXISTS "Users can view tasks for their clients" ON tasks;
DROP POLICY IF EXISTS "Users can create tasks for their clients" ON tasks;
DROP POLICY IF EXISTS "Users can update tasks for their clients" ON tasks;
DROP POLICY IF EXISTS "Users can delete tasks for their clients" ON tasks;

-- Create new policies for tasks using user_id
CREATE POLICY "Users can view own tasks"
  ON tasks FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own tasks"
  ON tasks FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own tasks"
  ON tasks FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own tasks"
  ON tasks FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
