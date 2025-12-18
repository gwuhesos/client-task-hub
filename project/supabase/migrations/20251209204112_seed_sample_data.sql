/*
  # Seed Sample Data for Selworthy Command Center

  1. Sample Users
    - Yulius (Owner)
    - Kris (Admin)

  2. Sample Clients
    - 2-3 example clients with different statuses

  3. Sample Projects
    - Multiple projects with different health statuses

  4. Sample Tasks
    - Tasks with various due dates and priorities

  5. Sample Calls
    - Upcoming meetings

  Note: This is sample data for testing and demonstration purposes.
*/

-- Insert sample users (using email/password auth handled separately)
INSERT INTO users (name, email, role) VALUES
  ('Yulius', 'yulius@selworthy.com', 'OWNER'),
  ('Kris', 'kris@selworthy.com', 'ADMIN')
ON CONFLICT (email) DO NOTHING;

-- Insert sample clients
INSERT INTO clients (id, name, internal_code, primary_contact_name, primary_contact_email, status, notes) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Acme Corporation', 'ACM', 'John Smith', 'john@acme.com', 'ACTIVE', 'Major enterprise client'),
  ('22222222-2222-2222-2222-222222222222', 'TechStart Inc', 'TSI', 'Sarah Johnson', 'sarah@techstart.com', 'ACTIVE', 'Fast-growing startup'),
  ('33333333-3333-3333-3333-333333333333', 'Global Solutions', 'GLS', 'Mike Williams', 'mike@globalsolutions.com', 'PAUSED', 'On hold pending budget approval')
ON CONFLICT (id) DO NOTHING;

-- Insert sample projects
INSERT INTO projects (id, client_id, name, description, status, health, last_activity_at, source_systems) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Q4 Marketing Campaign', 'Comprehensive digital marketing strategy', 'IN_PROGRESS', 'GREEN', NOW() - INTERVAL '1 day', '["HubSpot", "Asana"]'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'Website Redesign', 'Complete website overhaul', 'IN_PROGRESS', 'YELLOW', NOW() - INTERVAL '3 days', '["Asana", "Sheets"]'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '22222222-2222-2222-2222-222222222222', 'Lead Generation System', 'Automated lead gen funnel', 'WAITING_ON_CLIENT', 'RED', NOW() - INTERVAL '10 days', '["GHL", "HubSpot"]'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', '22222222-2222-2222-2222-222222222222', 'Social Media Management', 'Ongoing social media campaigns', 'IN_PROGRESS', 'GREEN', NOW() - INTERVAL '1 hour', '["HubSpot"]')
ON CONFLICT (id) DO NOTHING;

-- Insert sample tasks
INSERT INTO tasks (client_id, project_id, source, title, description, status, priority, due_date) VALUES
  -- Acme Corporation tasks
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ASANA', 'Review campaign creative assets', 'Final review of all marketing materials', 'OPEN', 'HIGH', CURRENT_DATE + INTERVAL '2 days'),
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'HUBSPOT', 'Set up email automation', 'Configure drip campaign sequences', 'IN_PROGRESS', 'MEDIUM', CURRENT_DATE + INTERVAL '5 days'),
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'SHEETS', 'Complete content audit', 'Review all existing website content', 'OPEN', 'CRITICAL', CURRENT_DATE - INTERVAL '1 day'),
  ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ASANA', 'Design homepage mockup', 'Create new homepage design', 'IN_PROGRESS', 'HIGH', CURRENT_DATE + INTERVAL '3 days'),
  
  -- TechStart Inc tasks
  ('22222222-2222-2222-2222-222222222222', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'GHL', 'Configure lead scoring', 'Set up automated lead scoring rules', 'OPEN', 'HIGH', CURRENT_DATE - INTERVAL '5 days'),
  ('22222222-2222-2222-2222-222222222222', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'HUBSPOT', 'Awaiting client feedback', 'Need approval on funnel strategy', 'ON_HOLD', 'CRITICAL', CURRENT_DATE - INTERVAL '3 days'),
  ('22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'HUBSPOT', 'Schedule next month posts', 'Plan and schedule social content', 'OPEN', 'MEDIUM', CURRENT_DATE + INTERVAL '7 days'),
  ('22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'ASANA', 'Review engagement metrics', 'Analyze social media performance', 'OPEN', 'LOW', CURRENT_DATE + INTERVAL '10 days'),
  
  -- Global Solutions tasks
  ('33333333-3333-3333-3333-333333333333', NULL, 'SHEETS', 'Budget review meeting', 'Prepare materials for budget discussion', 'OPEN', 'MEDIUM', CURRENT_DATE + INTERVAL '14 days')
ON CONFLICT DO NOTHING;

-- Insert sample calls
INSERT INTO calls (client_id, project_id, source, external_id, title, description, start_time, end_time, attendees, meeting_link) VALUES
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'GOOGLE_CALENDAR', 'gcal-001', 'ACM - Weekly Campaign Review', 'Review campaign progress and metrics', NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 1 hour', '["yulius@selworthy.com", "john@acme.com"]', 'https://meet.google.com/abc-defg-hij'),
  ('22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'GOOGLE_CALENDAR', 'gcal-002', 'TSI - Social Media Strategy', 'Monthly social media planning session', NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days 1 hour', '["kris@selworthy.com", "sarah@techstart.com"]', 'https://meet.google.com/xyz-uvwx-yz'),
  ('11111111-1111-1111-1111-111111111111', NULL, 'GOOGLE_CALENDAR', 'gcal-003', 'ACM - Quarterly Business Review', 'Q4 performance review and planning', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours', '["yulius@selworthy.com", "kris@selworthy.com", "john@acme.com"]', 'https://meet.google.com/qbr-meet-ing'),
  (NULL, NULL, 'GOOGLE_CALENDAR', 'gcal-004', 'Discovery Call - New Lead', 'Initial consultation with potential client', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 30 minutes', '["yulius@selworthy.com"]', 'https://meet.google.com/new-lead-call')
ON CONFLICT (source, external_id) DO NOTHING;

-- Insert sample integration configs
INSERT INTO client_integration_configs (client_id, hubspot_company_id, calendar_keyword) VALUES
  ('11111111-1111-1111-1111-111111111111', 'hs-acme-123', 'ACM'),
  ('22222222-2222-2222-2222-222222222222', 'hs-techstart-456', 'TSI'),
  ('33333333-3333-3333-3333-333333333333', NULL, 'GLS')
ON CONFLICT (client_id) DO NOTHING;
