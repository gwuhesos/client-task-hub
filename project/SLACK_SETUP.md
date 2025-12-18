# Slack Integration Setup Guide

This guide will help you set up Slack integration to create tasks from Slack messages.

## Prerequisites

- A Slack workspace where you have admin permissions
- Access to your Selworthy Command Center Supabase project

## Step 1: Create a Slack App

1. Go to https://api.slack.com/apps
2. Click **Create New App**
3. Choose **From scratch**
4. Enter app name: `Selworthy Command Center`
5. Select your workspace
6. Click **Create App**

## Step 2: Configure App Credentials

1. In your Slack app settings, go to **Basic Information**
2. Scroll down to **App Credentials**
3. Copy the **Signing Secret**
4. Add it to your `.env` file:
   ```
   SLACK_SIGNING_SECRET=your_signing_secret_here
   ```

## Step 3: Add Message Shortcut

1. In your Slack app settings, go to **Interactivity & Shortcuts**
2. Turn on **Interactivity**
3. Set the **Request URL** to:
   ```
   https://wusahowsxxeuwtkvunht.supabase.co/functions/v1/slack-task
   ```
   (Replace with your actual Supabase project URL)
4. Under **Shortcuts**, click **Create New Shortcut**
5. Choose **On messages**
6. Fill in the details:
   - **Name**: `Create Task from Message`
   - **Short Description**: `Create a task in Selworthy Command Center`
   - **Callback ID**: `create_task_from_message`
7. Click **Create**
8. Click **Save Changes**

## Step 4: Add Bot Token (Optional)

If you need to interact with Slack API from the backend:

1. Go to **OAuth & Permissions**
2. Under **Scopes**, add the following **Bot Token Scopes**:
   - `chat:write` (to send messages)
   - `channels:read` (to read channel information)
3. Scroll up and click **Install to Workspace**
4. Authorize the app
5. Copy the **Bot User OAuth Token**
6. Add it to your `.env` file:
   ```
   SLACK_BOT_TOKEN=xoxb-your-bot-token-here
   ```

## Step 5: Configure Supabase Environment Variables

The Slack credentials need to be available to your edge function:

1. Go to your Supabase Dashboard
2. Navigate to **Project Settings** → **Edge Functions**
3. Add the following secrets:
   - Name: `SLACK_SIGNING_SECRET`, Value: (your signing secret)
   - Name: `SLACK_BOT_TOKEN`, Value: (your bot token, if needed)

## Step 6: Test the Integration

1. In your Slack workspace, open any channel
2. Hover over any message
3. Click the **More actions** button (three dots)
4. Select **Create Task from Message**
5. The task should be created in your Task Inbox

## How It Works

1. **User Action**: User right-clicks a Slack message and selects "Create Task from Message"
2. **Slack Webhook**: Slack sends a POST request to your edge function with the message data
3. **Signature Verification**: The edge function verifies the request is from Slack using the signing secret
4. **Task Creation**: A new record is created in the `task_inbox` table
5. **Task Management**: Users can view, edit, and assign tasks in the Task Inbox page

## Task Inbox Features

The Task Inbox page (`/tasks/inbox`) allows you to:

- View all incoming tasks from Slack
- Edit task details (title, description, priority, due date)
- Map tasks to clients and projects
- Add notes
- Mark tasks as assigned
- Click through to the original Slack message

## Troubleshooting

### "Invalid Slack signature" error

- Verify your `SLACK_SIGNING_SECRET` is correct
- Make sure the secret is set in both `.env` and Supabase Edge Functions secrets

### Tasks not appearing in inbox

- Check that the edge function is deployed correctly
- Verify the Request URL in Slack settings is correct
- Check Supabase logs for any errors

### "No users found in system" error

- This occurs if there are no authenticated users in your system
- Log in to the Command Center first to create a user
- The edge function will assign incoming tasks to existing users

## Security Notes

- Never commit your `.env` file with real credentials to version control
- The signing secret is used to verify requests are genuinely from Slack
- All tasks are protected by Row Level Security (RLS) policies
- Only authenticated users can view their own tasks

## Additional Resources

- [Slack API Documentation](https://api.slack.com/docs)
- [Message Shortcuts Documentation](https://api.slack.com/interactivity/shortcuts/using)
- [Slack Signature Verification](https://api.slack.com/authentication/verifying-requests-from-slack)
