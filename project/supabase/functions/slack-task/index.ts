import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

export const config = {
  auth: false
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey, X-Slack-Request-Timestamp, X-Slack-Signature",
};

interface SlackMessagePayload {
  type: string;
  user: {
    id: string;
    name?: string;
  };
  message: {
    type: string;
    text: string;
    ts: string;
  };
  channel: {
    id: string;
    name?: string;
  };
  response_url?: string;
  trigger_id?: string;
}

async function verifySlackSignature(
  timestamp: string,
  body: string,
  signature: string,
  signingSecret: string
): Promise<boolean> {
  const fiveMinutesAgo = Math.floor(Date.now() / 1000) - 60 * 5;
  const requestTimestamp = parseInt(timestamp);

  if (requestTimestamp < fiveMinutesAgo) {
    return false;
  }

  const baseString = `v0:${timestamp}:${body}`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(signingSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(baseString)
  );

  const hashArray = Array.from(new Uint8Array(signatureBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  const computedSignature = `v0=${hashHex}`;

  return computedSignature === signature;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const slackSigningSecret = Deno.env.get('SLACK_SIGNING_SECRET');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    console.log('Received request to slack-task function');
    console.log('Has signing secret:', !!slackSigningSecret);

    if (!slackSigningSecret) {
      console.error('Missing SLACK_SIGNING_SECRET');
      return new Response(
        JSON.stringify({ error: 'Slack signing secret not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const timestamp = req.headers.get('x-slack-request-timestamp');
    const signature = req.headers.get('x-slack-signature');

    console.log('Timestamp:', timestamp);
    console.log('Signature:', signature ? 'present' : 'missing');

    if (!timestamp || !signature) {
      console.error('Missing signature headers');
      return new Response(
        JSON.stringify({ error: 'Missing Slack signature headers' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const rawBody = await req.text();
    console.log('Raw body length:', rawBody.length);

    const isValid = await verifySlackSignature(
      timestamp,
      rawBody,
      signature,
      slackSigningSecret
    );

    console.log('Signature valid:', isValid);

    if (!isValid) {
      console.error('Invalid signature');
      return new Response(
        JSON.stringify({ error: 'Invalid Slack signature' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const formData = new URLSearchParams(rawBody);
    const payloadString = formData.get('payload');

    console.log('Has payload:', !!payloadString);

    if (!payloadString) {
      console.error('No payload in request');
      return new Response(
        JSON.stringify({ error: 'No payload found in request' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const payload: SlackMessagePayload = JSON.parse(payloadString);
    console.log('Payload type:', payload.type);

    (async () => {
      try {
        console.log('Starting async task creation');
        const supabase = createClient(supabaseUrl, supabaseKey);

        const userId = 'e41d3f37-192f-4ca6-a7a9-6bec3a4ebdd3';
        console.log('Using master user ID for task assignment');

        const messageText = payload.message.text || '';
        const title = messageText.length > 80 ? messageText.substring(0, 77) + '...' : messageText;

        console.log('Inserting task into inbox');
        const { error: insertError } = await supabase
          .from('task_inbox')
          .insert({
            user_id: userId,
            source: 'slack',
            title: title,
            description: messageText,
            slack_channel: payload.channel.id,
            slack_message_ts: payload.message.ts,
            created_by_slack_user: payload.user.id,
            status: 'unmapped',
            priority: 'none',
          });

        if (insertError) {
          console.error('Insert error:', insertError);
        } else {
          console.log('Task successfully created in inbox');
        }
      } catch (asyncError) {
        console.error('Async processing error:', asyncError);
      }
    })();

    console.log('Returning 200 response to Slack');
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  } catch (error) {
    console.error('Slack webhook error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});