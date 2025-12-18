# Asana Integration Setup Guide

This guide will walk you through setting up the Asana integration to import tasks and projects into your Selworthy Dashboard.

## Overview

The Asana integration allows you to:
- Connect your Asana account via OAuth
- Import projects from your Asana workspaces
- Import tasks assigned to you
- Sync tasks with due dates and completion status
- Automatically match Asana projects to your clients

## Prerequisites

Before you begin, you need:
1. An Asana account with projects and tasks
2. The Asana OAuth app credentials (already configured in your `.env` file)

## Configuration

### Step 1: Configure Asana App Distribution (CRITICAL)

Your Asana OAuth app is already created with the following details:
- **App Name**: Selworthy Dashboard
- **Client ID**: 1212366384005550
- **Client Secret**: (already configured)

**IMPORTANT - Enable Distribution First:**

1. Go to [Asana Developer Console](https://app.asana.com/0/developer-console)
2. Select your "Selworthy Dashboard" app
3. Click on **"Manage Distribution"** in the left sidebar
4. Under distribution settings, choose one of these options:
   - **Option A (Recommended for Testing)**: Select "Available to install for any user" - This allows anyone with the link to install
   - **Option B**: Select "Available to my organization only" and add your workspace/organization
   - **Option C**: Manually add specific workspaces under "Workspace allowlist"
5. Click **Save** at the bottom

**Configure Redirect URI:**

1. In the same app, go to **"OAuth"** settings
2. Add this redirect URI:
   ```
   https://wusahowsxxeuwtkvunht.supabase.co/functions/v1/asana-oauth-callback
   ```
3. Click **"Add"** or **"Save"**

### Step 2: Connect Asana in Settings

1. Log in to your Selworthy Dashboard
2. Navigate to **Settings** page
3. Click **Add Integration**
4. Select **Asana** from the dropdown
5. Click **Connect with Asana**
6. A popup will open asking you to authorize the app
7. Select the workspace(s) you want to grant access to
8. Click **Allow** to authorize

Once authorized, you'll see Asana appear in your integrations list with an "Active" badge.

### Step 3: Sync Your Data

After connecting Asana, you can sync your tasks and projects:

1. Find the Asana integration in your Settings page
2. Click the **Sync** button (download icon)
3. The sync will:
   - Import all projects from your Asana workspaces
   - Import all tasks assigned to you
   - Match projects to your existing clients
   - Preserve due dates and completion status

## How It Works

### Project Import
- All non-archived projects from your Asana workspaces are imported
- Projects are automatically linked to your first client (you can reassign them later)
- Project completion status is preserved

### Task Import
- Tasks assigned to you are imported with:
  - Title and description
  - Due dates
  - Completion status
  - Source marked as "asana"
- Tasks are linked to the same client as their projects

### Data Sync
- Initial sync imports all data
- Subsequent syncs update existing records (using external_id)
- No duplicates are created

## Troubleshooting

### "This app is not available to your Asana workspace or organization"

This is the most common error. You need to configure the app distribution:

1. Go to [Asana Developer Console](https://app.asana.com/0/developer-console)
2. Select your "Selworthy Dashboard" app
3. Click **"Manage Distribution"** in the left sidebar
4. Choose "Available to install for any user" OR add your specific workspace
5. Click **Save**
6. Try connecting again

### "Asana OAuth is not configured"
Make sure the environment variables are set:
```bash
VITE_ASANA_CLIENT_ID=1212366384005550
VITE_ASANA_CLIENT_SECRET=1e29dc5202f144c143e02b712138be70
```

### "Failed to exchange code for token"
Verify that the redirect URI in your Asana app settings matches exactly:
```
https://wusahowsxxeuwtkvunht.supabase.co/functions/v1/asana-oauth-callback
```

### Token Refresh
Access tokens expire after some time. The sync function automatically refreshes tokens when needed, so you don't need to reconnect manually.

### No Projects Imported
Make sure:
1. You have projects in your Asana workspace
2. The projects are not archived
3. You granted access to the correct workspace during OAuth

## API Endpoints

The integration uses these edge functions:

- **asana-oauth-callback**: Handles OAuth authorization and stores credentials
- **sync-asana-tasks**: Syncs tasks and projects from Asana

## Security Notes

- OAuth tokens are stored securely in the database
- Tokens are automatically refreshed when expired
- The integration is read-only (no data is written back to Asana)
- All API calls are authenticated with your user session

## Next Steps

After setting up Asana:
1. Review imported projects in the **Projects** page
2. Reassign projects to the correct clients if needed
3. Review imported tasks in the **Tasks** page
4. Set up regular syncs to keep data up to date

For questions or issues, refer to the main README.md or check the edge function logs in your Supabase dashboard.
