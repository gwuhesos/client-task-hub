# Avoma Integration Setup Guide

This guide explains how to configure and use the Avoma integration to import historical call data and enable automatic health scoring.

## Prerequisites

1. An active Avoma account with API access
2. Your Avoma API key
3. A webhook secret for secure communication

## Step 1: Configure Avoma Credentials

### 1.1 Get Your Avoma API Key

1. Log into your Avoma account
2. Navigate to **Settings** → **Integrations** → **API**
3. Copy your API key

### 1.2 Update Environment Variables

Open your `.env` file in the project root and update these values:

```env
AVOMA_API_KEY=your_actual_avoma_api_key_here
AVOMA_WEBHOOK_SECRET=your_chosen_webhook_secret_here
```

**Note:** The webhook secret can be any random string you create. Keep it secure - you'll need it when setting up the Avoma webhook.

### 1.3 Configure Supabase Edge Function Secrets

The edge functions need access to your Avoma credentials:

1. Go to your [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project
3. Navigate to **Edge Functions** → **Secrets**
4. Add two secrets:
   - `AVOMA_API_KEY`: Your Avoma API key
   - `AVOMA_WEBHOOK_SECRET`: The same secret from your `.env` file

## Step 2: Set Up Avoma Webhook (Optional but Recommended)

To receive real-time updates when new calls are completed:

1. Log into your Avoma account
2. Navigate to **Settings** → **Webhooks**
3. Click **Add Webhook**
4. Configure:
   - **Webhook URL**: `https://your-project.supabase.co/functions/v1/avoma-webhook`
   - **Event Type**: Select `call.summary.ready`
   - **Secret**: Enter the same `AVOMA_WEBHOOK_SECRET` from your `.env` file
5. Save the webhook

**Finding your Supabase URL:**
- It's in your `.env` file as `VITE_SUPABASE_URL`
- Format: `https://[project-id].supabase.co`

## Step 3: Import Historical Calls

Once configured, you can import your existing Avoma calls:

### Using the UI (Recommended)

1. Navigate to **Settings** in your app
2. Scroll to the **Avoma Call Import** section
3. (Optional) Select a date range to limit the import
4. Click **Import Avoma Calls**
5. Wait for the import to complete
6. Review the results summary

### What Happens During Import

The import process:
1. ✅ Fetches up to 100 calls from Avoma (within your date range)
2. ✅ Analyzes each call for sentiment, risk signals, and engagement
3. ✅ Matches calls to your clients and projects based on email domains
4. ✅ Calculates health scores using the hybrid health system
5. ✅ Updates project health automatically (only if not manually overridden)
6. ✅ Stores all call data in the `avoma_calls` table

## Step 4: Verify the Integration

After importing:

1. Go to **Projects** page
2. You should see health badges on projects that have calls
3. Click into a project
4. Navigate to the **Health** tab - you should see system health scores
5. Navigate to the **Avoma Insights** tab - you should see call data

## Understanding Health Scoring

The system uses a weighted algorithm to calculate health scores:

### Weighting
- **Sentiment (60%)**: Based on client sentiment (positive/neutral/negative) and trends
- **Risk Signals (30%)**: Deductions based on detected risks:
  - Pricing objections: -10 points
  - Delays/postponements: -15 points
  - Competitors mentioned: -15 points
  - Cancel/pause talk: -25 points
  - Dissatisfaction: -20 points
  - Missed expectations: -15 points
- **Engagement (10%)**: Based on talk time balance and follow-up commitment

### Status Thresholds
- **Green**: Score ≥ 70
- **Yellow**: Score ≥ 40
- **Red**: Score < 40

### Manual Override
You can always override the system score:
1. Go to a project's **Health** tab
2. Enable **Manual Override**
3. Select your health status
4. Provide a reason
5. Click **Save Override**

The manual override takes precedence over system calculations.

## Automatic Client/Project Matching

The system automatically links calls to clients and projects:

### Matching Logic
1. Extracts participant email addresses from the call
2. Looks for client records where the email domain matches
3. If a client is found, looks for an active project for that client
4. If both are found, the call is linked to that project

### Improving Match Accuracy
To improve automatic matching:
1. Ensure your clients have accurate email addresses in the **Clients** page
2. Keep project statuses up to date (system prefers `in_progress` projects)
3. Use the full email domain in client records (e.g., `@acmecorp.com`)

## Troubleshooting

### Import Returns Zero Results
- ✅ Verify your `AVOMA_API_KEY` is correct in both `.env` and Supabase secrets
- ✅ Check that you have calls in Avoma within your date range
- ✅ Ensure your Avoma API key has the correct permissions

### Calls Not Matching to Projects
- ✅ Verify client email domains match call participants
- ✅ Check that you have active projects (status `open` or `in_progress`)
- ✅ Review the `avoma_calls` table - calls are still stored even if not matched

### Webhook Not Working
- ✅ Verify the webhook URL is correct
- ✅ Check that `AVOMA_WEBHOOK_SECRET` matches in all locations
- ✅ Test the webhook in Avoma's webhook settings
- ✅ Check Supabase Edge Function logs for errors

### Health Scores Not Updating
- ✅ Verify you haven't set a manual override (which takes precedence)
- ✅ Check that calls are successfully linked to projects
- ✅ Review the `projects` table - look for `system_health_score` values

## API Endpoints

### Import Avoma Calls
```
POST https://your-project.supabase.co/functions/v1/import-avoma-calls
Authorization: Bearer [your-user-token]
Content-Type: application/json

{
  "startDate": "2024-01-01",  // optional
  "endDate": "2024-12-31",    // optional
  "limit": 100                // optional, default 50
}
```

### Avoma Webhook
```
POST https://your-project.supabase.co/functions/v1/avoma-webhook
x-avoma-signature: [webhook-secret]
Content-Type: application/json

{
  "event": "call.summary.ready",
  "callId": "call-123",
  "data": { ... }
}
```

### Update Project Health
```
POST https://your-project.supabase.co/functions/v1/update-project-health
Authorization: Bearer [your-user-token]
Content-Type: application/json

{
  "projectId": "uuid",
  "manualHealthStatus": "yellow",  // or null to remove override
  "manualHealthReason": "Client mentioned budget concerns"
}
```

## Database Schema

### avoma_calls Table
Stores all imported Avoma call data:
- `avoma_call_id`: Unique Avoma identifier
- `project_id`: Linked project (nullable)
- `client_id`: Linked client (nullable)
- `timestamp`: When the call occurred
- `sentiment_client`: Client sentiment
- `talk_time_client_percentage`: Client talk time
- `risk_flags`: Array of detected risk signals
- `topics`: Array of discussion topics
- `next_steps`: Array of action items
- `raw_json`: Complete Avoma payload

### projects Table (Health Fields)
- `system_health_score`: Calculated score (0-100)
- `system_health_status`: green/yellow/red
- `last_system_health_update`: When score was calculated
- `manual_health_status`: Manual override status
- `manual_health_reason`: Why it was overridden
- `manual_health_updated_by`: User who set override
- `avoma_metrics`: JSON with latest call insights

## Support

For issues or questions:
1. Check the browser console for errors
2. Review Supabase Edge Function logs
3. Verify all environment variables are set correctly
4. Test the Avoma API key directly using curl or Postman
