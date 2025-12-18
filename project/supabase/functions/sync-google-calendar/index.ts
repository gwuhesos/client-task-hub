import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseKey) {
      return new Response(
        JSON.stringify({ error: "Missing Supabase configuration" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: credential } = await supabase
      .from("integration_credentials")
      .select("*")
      .eq("integration_name", "GOOGLE_CALENDAR")
      .eq("is_active", true)
      .maybeSingle();

    if (!credential) {
      return new Response(
        JSON.stringify({
          error: "No active Google Calendar integration found",
          message: "Please connect Google Calendar in Settings first"
        }),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (!credential.access_token) {
      return new Response(
        JSON.stringify({
          error: "Missing OAuth token",
          message: "Please reconnect your Google Calendar account in Settings"
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    let accessToken = credential.access_token;

    if (credential.token_expiry && new Date(credential.token_expiry) < new Date()) {
      if (!credential.refresh_token) {
        return new Response(
          JSON.stringify({
            error: "Token expired",
            message: "Please reconnect your Google Calendar account in Settings"
          }),
          {
            status: 401,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
      const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");

      if (!clientId || !clientSecret) {
        return new Response(
          JSON.stringify({
            error: "OAuth configuration missing",
            message: "Google OAuth is not properly configured"
          }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: credential.refresh_token,
          grant_type: "refresh_token",
        }),
      });

      if (!tokenResponse.ok) {
        return new Response(
          JSON.stringify({
            error: "Failed to refresh token",
            message: "Please reconnect your Google Calendar account in Settings"
          }),
          {
            status: 401,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      const tokenData = await tokenResponse.json();
      accessToken = tokenData.access_token;

      await supabase
        .from("integration_credentials")
        .update({
          access_token: tokenData.access_token,
          token_expiry: new Date(Date.now() + tokenData.expires_in * 1000).toISOString(),
        })
        .eq("id", credential.id);
    }

    const calendarId = credential.additional_config?.calendar_id || "primary";

    const now = new Date();
    const timeMin = now.toISOString();
    const timeMax = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

    const calendarUrl = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?` +
      `timeMin=${timeMin}&` +
      `timeMax=${timeMax}&` +
      `singleEvents=true&` +
      `orderBy=startTime&` +
      `maxResults=100`;

    const calendarResponse = await fetch(calendarUrl, {
      headers: {
        "Authorization": `Bearer ${accessToken}`,
      },
    });

    if (!calendarResponse.ok) {
      const errorText = await calendarResponse.text();
      return new Response(
        JSON.stringify({
          error: "Failed to fetch calendar events",
          details: errorText,
          message: "Please reconnect your Google Calendar account in Settings"
        }),
        {
          status: calendarResponse.status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const calendarData = await calendarResponse.json();
    const events = calendarData.items || [];

    let syncedCount = 0;
    let errorCount = 0;

    for (const event of events) {
      if (!event.start?.dateTime || !event.end?.dateTime) {
        continue;
      }

      let meetingLink = event.hangoutLink || event.conferenceData?.entryPoints?.[0]?.uri || null;

      if (!meetingLink) {
        const textToSearch = `${event.description || ''} ${event.location || ''}`;
        const zoomMatch = textToSearch.match(/https?:\/\/([\w-]+\.)?zoom\.us\/[^\s<)"']+/i);
        const teamsMatch = textToSearch.match(/https?:\/\/teams\.microsoft\.com\/[^\s<)"']+/i);
        const meetMatch = textToSearch.match(/https?:\/\/meet\.google\.com\/[^\s<)"']+/i);

        meetingLink = zoomMatch?.[0] || teamsMatch?.[0] || meetMatch?.[0] || null;
      }

      const { error } = await supabase
        .from("calls")
        .upsert({
          external_id: event.id,
          source: "GOOGLE_CALENDAR",
          title: event.summary || "No title",
          description: event.description || null,
          start_time: event.start.dateTime,
          end_time: event.end.dateTime,
          attendees: event.attendees?.map((a: any) => ({
            email: a.email,
            name: a.displayName || a.email,
            status: a.responseStatus,
          })) || [],
          meeting_link: meetingLink,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: "external_id,source",
          ignoreDuplicates: false,
        });

      if (error) {
        console.error("Error syncing event:", error);
        errorCount++;
      } else {
        syncedCount++;
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Successfully synced ${syncedCount} calendar events`,
        synced: syncedCount,
        errors: errorCount,
        total: events.length,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Sync error:", error);
    return new Response(
      JSON.stringify({
        error: "Internal server error",
        details: error.message,
        message: "An unexpected error occurred during sync"
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});