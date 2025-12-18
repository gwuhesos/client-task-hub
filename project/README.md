# Selworthy Command Center

A comprehensive project and client oversight dashboard for agencies. Provides read-only visibility into active projects, upcoming client calls, and outstanding tasks across multiple integration sources.

## Features

- **Dashboard**: Overview of all active projects with health indicators, status tracking, and task counts
- **Upcoming Calls**: Chronological view of scheduled meetings with associated client tasks
- **Tasks**: Global task board with filtering by client, source, status, and due date
- **Clients**: Client management with project tracking, task monitoring, and integration configuration
- **Settings**: Integration status monitoring and data synchronization controls

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite
- **Styling**: Tailwind CSS
- **Icons**: Lucide React
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth (Email/Password)

## Getting Started

### Prerequisites

- Node.js 18+ and npm
- Supabase account and project

### Installation

1. Install dependencies:
```bash
npm install
```

2. The `.env` file is already configured with Supabase credentials

3. Start the development server:
```bash
npm run dev
```

4. Build for production:
```bash
npm run build
```

## Database Setup

The database schema has been created with the following tables:
- `users` - System users (Yulius and Kris)
- `clients` - Client accounts with status tracking
- `client_integration_configs` - Integration mappings per client
- `projects` - Projects with health and status indicators
- `calls` - Upcoming meetings from calendar integrations
- `tasks` - Tasks from various sources (Asana, HubSpot, GHL, Sheets)

Sample data has been seeded including:
- 2 users: Yulius (Owner) and Kris (Admin)
- 3 clients with various statuses
- Multiple projects with different health indicators
- Sample tasks with various due dates
- Upcoming calls

## Authentication

To test the application, you'll need to create user accounts in Supabase Auth for:
- Yulius: yulius@selworthy.com
- Kris: kris@selworthy.com

You can create these users via the Supabase dashboard under Authentication > Users.

## Integration Configuration

The application supports the following integrations (read-only in v1):

1. **HubSpot** - CRM for contacts, deals, and tasks
2. **GoHighLevel (GHL)** - Pipeline and opportunity management
3. **Asana** - Project and task management
4. **Google Calendar** - Meeting scheduling and calendar sync
5. **Slack** - Team communication and activity feed
6. **Google Sheets** - Spreadsheet task tracking
7. **Meta Ads** - Facebook and Instagram advertising metrics
8. **Google Ads** - Search and display advertising metrics

Integration credentials are configured via environment variables in production.

## Features by Screen

### Dashboard
- Filterable project table with client, status, and health indicators
- Real-time task counts (open and overdue)
- Next scheduled call per project
- Last activity tracking

### Calls
- Two-panel view: upcoming calls list + selected call details
- Client assignment for unmapped calendar events
- Task breakdown by due date (overdue, today, next 7 days)
- Direct meeting join links

### Tasks
- Comprehensive task table with multiple filter options
- Source badges (Asana, HubSpot, GHL, Sheets)
- Priority and status indicators
- Overdue task highlighting

### Clients
- Client list with quick stats
- Detailed client view with:
  - Project status overview
  - Task monitoring
  - Integration configuration management
  - Next scheduled call

### Settings
- Integration status indicators
- Manual data sync trigger
- Read-only v1 notification

## Development

### Project Structure

```
src/
├── components/     # Reusable UI components
│   └── Layout.tsx  # Main sidebar layout
├── contexts/       # React contexts
│   └── AuthContext.tsx
├── lib/           # Utilities and configurations
│   ├── supabase.ts
│   └── database.types.ts
├── pages/         # Main application pages
│   ├── Dashboard.tsx
│   ├── Calls.tsx
│   ├── Tasks.tsx
│   ├── Clients.tsx
│   ├── Settings.tsx
│   └── Login.tsx
└── App.tsx        # Root component with routing
```

### Health Calculation Logic

Projects are automatically assigned health indicators:
- **RED**: Tasks overdue by > 2 days OR no calls in next 14 days + no activity in 7 days
- **YELLOW**: Tasks due within 48 hours OR no upcoming calls but recent activity
- **GREEN**: All other projects

### Call-to-Client Mapping

Calendar events are automatically mapped to clients using:
1. `calendar_keyword` from client integration config
2. Client `internal_code` in event title
3. Manual assignment via UI for unmapped calls

## Future Enhancements (v2+)

- Write-back capabilities to external tools
- Real-time notifications and alerts
- Client-facing limited access portal
- Advanced reporting and analytics
- Automated health scoring updates
- CRON-based data synchronization

## License

Proprietary - Selworthy Agency
