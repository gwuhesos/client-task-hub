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
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");

    if (error) {
      return new Response(
        JSON.stringify({ error: "OAuth error", details: error }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (!code || !state) {
      return new Response(
        JSON.stringify({ error: "Missing code or state parameter" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const stateData = JSON.parse(decodeURIComponent(state));
    const { userId, integrationType, redirectUrl } = stateData;

    const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
    const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!clientId || !clientSecret || !supabaseUrl || !supabaseKey) {
      return new Response(
        JSON.stringify({ error: "Missing environment variables" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${supabaseUrl}/functions/v1/google-oauth-callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.text();
      return new Response(
        JSON.stringify({ error: "Failed to exchange code for token", details: errorData }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const tokenData = await tokenResponse.json();
    const { access_token, refresh_token, expires_in } = tokenData;

    const userInfoResponse = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: {
          Authorization: `Bearer ${access_token}`,
        },
      }
    );

    const userInfo = await userInfoResponse.json();
    const connectedEmail = userInfo.email;

    const tokenExpiry = new Date(Date.now() + expires_in * 1000).toISOString();

    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: existingCredential } = await supabase
      .from("integration_credentials")
      .select("*")
      .eq("user_id", userId)
      .eq("integration_name", integrationType)
      .maybeSingle();

    if (existingCredential) {
      await supabase
        .from("integration_credentials")
        .update({
          access_token,
          refresh_token,
          token_expiry: tokenExpiry,
          connected_email: connectedEmail,
          is_active: true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingCredential.id);
    } else {
      await supabase.from("integration_credentials").insert({
        user_id: userId,
        integration_name: integrationType,
        access_token,
        refresh_token,
        token_expiry: tokenExpiry,
        connected_email: connectedEmail,
        is_active: true,
      });
    }

    const finalRedirectUrl = `${redirectUrl}?success=true&integration=${integrationType}`;
    return new Response(null, {
      status: 302,
      headers: {
        ...corsHeaders,
        Location: finalRedirectUrl,
      },
    });
  } catch (error) {
    console.error("OAuth callback error:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error", details: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});