/*
  # Create Daily Quotes Table

  1. New Tables
    - `daily_quotes`
      - `id` (uuid, primary key)
      - `quote` (text) - The motivational quote text
      - `author` (text) - Author of the quote
      - `category` (text) - Category like 'motivational', 'success', 'leadership'
      - `date_shown` (date) - The date this quote was displayed
      - `created_at` (timestamptz) - When the quote was fetched
  
  2. Security
    - Enable RLS on `daily_quotes` table
    - Allow authenticated users to read quotes
    - Only system can insert quotes (via edge function)

  3. Purpose
    - Store motivational quotes that rotate daily
    - Provide inspiration and motivation to users
    - Track which quotes have been shown when
*/

CREATE TABLE IF NOT EXISTS daily_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote text NOT NULL,
  author text NOT NULL,
  category text DEFAULT 'motivational',
  date_shown date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE daily_quotes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read quotes"
  ON daily_quotes
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Service role can insert quotes"
  ON daily_quotes
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- Create index for efficient date lookups
CREATE INDEX IF NOT EXISTS idx_daily_quotes_date_shown ON daily_quotes(date_shown DESC);