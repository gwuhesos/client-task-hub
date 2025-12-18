import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface AvomaWebhookPayload {
  event: string;
  callId: string;
  data?: any;
}

interface AvomaCallSummary {
  id: string;
  startTime: string;
  endTime: string;
  title: string;
  participants: Array<{ email: string; name: string; type: string }>;
  sentiment?: {
    overall: string;
    client?: string;
    team?: string;
    trend?: string;
  };
  talkTime?: {
    clientPercentage?: number;
    teamPercentage?: number;
  };
  topics?: string[];
  actionItems?: string[];
  risks?: string[];
  nextMeetingScheduled?: boolean;
}

function extractRiskFlags(summary: AvomaCallSummary): string[] {
  const risks: string[] = [];
  const text = JSON.stringify(summary).toLowerCase();
  
  if (text.includes('pricing') || text.includes('cost') || text.includes('expensive')) {
    risks.push('pricing objection');
  }
  if (text.includes('delay') || text.includes('postpone') || text.includes('reschedule')) {
    risks.push('delays');
  }
  if (text.includes('competitor') || text.includes('alternative')) {
    risks.push('competitor');
  }
  if (text.includes('cancel') || text.includes('pause') || text.includes('stop')) {
    risks.push('pause_cancel');
  }
  if (text.includes('unhappy') || text.includes('disappointed') || text.includes('frustrated')) {
    risks.push('dissatisfaction');
  }
  if (text.includes('expected') || text.includes('thought it would')) {
    risks.push('missed expectations');
  }
  
  if (summary.risks) {
    risks.push(...summary.risks);
  }
  
  return [...new Set(risks)];
}

function computeHealthScore(avomaData: {
  sentimentClient: string;
  sentimentTrend?: string;
  riskFlags: string[];
  talkTimeClient: number;
  talkTimeTeam: number;
  nextMeetingScheduled: boolean;
  daysSinceLastCall: number;
}): { score: number; status: string } {
  const W_SENT = 0.60;
  const W_RISK = 0.30;
  const W_ENGAGE = 0.10;

  let sentimentScore = 50;
  if (avomaData.sentimentClient === 'positive') sentimentScore += 30;
  if (avomaData.sentimentClient === 'neutral') sentimentScore += 10;
  if (avomaData.sentimentClient === 'negative') sentimentScore -= 30;

  if (avomaData.sentimentTrend === 'improving') sentimentScore += 15;
  if (avomaData.sentimentTrend === 'declining') sentimentScore -= 15;

  sentimentScore = Math.max(0, Math.min(100, sentimentScore));

  let riskScore = 100;
  avomaData.riskFlags.forEach(flag => {
    if (flag.includes('pricing')) riskScore -= 10;
    if (flag.includes('delay')) riskScore -= 15;
    if (flag.includes('competitor')) riskScore -= 15;
    if (flag.includes('pause') || flag.includes('cancel')) riskScore -= 25;
    if (flag.includes('dissatisfaction')) riskScore -= 20;
    if (flag.includes('missed expectations')) riskScore -= 15;
  });
  riskScore = Math.max(0, Math.min(100, riskScore));

  let engageScore = 50;
  const c = avomaData.talkTimeClient;
  const t = avomaData.talkTimeTeam;

  if (c >= 35 && c <= 65) engageScore += 10;
  if (c > 80) engageScore -= 10;
  if (t > 80) engageScore -= 5;

  if (!avomaData.nextMeetingScheduled) engageScore -= 5;
  if (avomaData.daysSinceLastCall > 14) engageScore -= 5;

  engageScore = Math.max(0, Math.min(100, engageScore));

  const finalScore = Math.round(
    sentimentScore * W_SENT +
    riskScore * W_RISK +
    engageScore * W_ENGAGE
  );

  let status = 'red';
  if (finalScore >= 70) status = 'green';
  else if (finalScore >= 40) status = 'yellow';

  return { score: finalScore, status };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const webhookSecret = Deno.env.get('AVOMA_WEBHOOK_SECRET');
    const avomaApiKey = Deno.env.get('AVOMA_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const signature = req.headers.get('x-avoma-signature');
    
    if (webhookSecret && signature !== webhookSecret) {
      return new Response(
        JSON.stringify({ error: 'Invalid signature' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const payload: AvomaWebhookPayload = await req.json();

    if (payload.event !== 'call.summary.ready') {
      return new Response(
        JSON.stringify({ message: 'Event ignored', event: payload.event }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let callSummary: AvomaCallSummary;
    
    if (payload.data) {
      callSummary = payload.data;
    } else if (avomaApiKey) {
      const avomaResponse = await fetch(
        `https://api.avoma.com/v1/calls/${payload.callId}`,
        {
          headers: {
            'Authorization': `Bearer ${avomaApiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (!avomaResponse.ok) {
        throw new Error(`Avoma API error: ${avomaResponse.statusText}`);
      }

      callSummary = await avomaResponse.json();
    } else {
      return new Response(
        JSON.stringify({ error: 'No call data and no API key configured' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    const sentimentClient = callSummary.sentiment?.client || callSummary.sentiment?.overall || 'neutral';
    const sentimentTeam = callSummary.sentiment?.team || 'neutral';
    const sentimentTrend = callSummary.sentiment?.trend || 'stable';
    const talkTimeClient = callSummary.talkTime?.clientPercentage || 50;
    const talkTimeTeam = callSummary.talkTime?.teamPercentage || 50;
    const riskFlags = extractRiskFlags(callSummary);
    const topics = callSummary.topics || [];
    const nextSteps = callSummary.actionItems || [];

    const clientEmails = callSummary.participants
      .filter(p => p.type === 'external' || p.email.includes('@'))
      .map(p => p.email.toLowerCase());

    let projectId: string | null = null;
    let clientId: string | null = null;

    if (clientEmails.length > 0) {
      const domain = clientEmails[0].split('@')[1];
      
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .ilike('primary_contact_email', `%${domain}%`)
        .maybeSingle();

      if (client) {
        clientId = client.id;
        
        const { data: project } = await supabase
          .from('projects')
          .select('id')
          .eq('client_id', client.id)
          .eq('status', 'in_progress')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (project) {
          projectId = project.id;
        }
      }
    }

    const { data: existingCall } = await supabase
      .from('avoma_calls')
      .select('id')
      .eq('avoma_call_id', payload.callId)
      .maybeSingle();

    if (!existingCall) {
      await supabase.from('avoma_calls').insert({
        avoma_call_id: payload.callId,
        project_id: projectId,
        client_id: clientId,
        timestamp: callSummary.startTime,
        sentiment_client: sentimentClient,
        sentiment_team: sentimentTeam,
        talk_time_client_percentage: talkTimeClient,
        talk_time_team_percentage: talkTimeTeam,
        risk_flags: riskFlags,
        topics: topics,
        next_steps: nextSteps,
        raw_json: callSummary,
      });
    }

    if (projectId) {
      const { data: recentCalls } = await supabase
        .from('avoma_calls')
        .select('timestamp')
        .eq('project_id', projectId)
        .order('timestamp', { ascending: false })
        .limit(2);

      const daysSinceLastCall = recentCalls && recentCalls.length > 1
        ? Math.floor(
            (new Date(recentCalls[0].timestamp).getTime() -
              new Date(recentCalls[1].timestamp).getTime()) /
            (1000 * 60 * 60 * 24)
          )
        : 0;

      const healthResult = computeHealthScore({
        sentimentClient,
        sentimentTrend,
        riskFlags,
        talkTimeClient,
        talkTimeTeam,
        nextMeetingScheduled: callSummary.nextMeetingScheduled || false,
        daysSinceLastCall,
      });

      const { data: project } = await supabase
        .from('projects')
        .select('manual_health_status')
        .eq('id', projectId)
        .single();

      if (!project?.manual_health_status) {
        await supabase
          .from('projects')
          .update({
            system_health_score: healthResult.score,
            system_health_status: healthResult.status,
            last_system_health_update: new Date().toISOString(),
            avoma_sentiment_score: sentimentScore,
            avoma_risk_score: 100 - riskFlags.length * 10,
            avoma_engagement_score: talkTimeClient,
            avoma_metrics: {
              lastCallSentiment: sentimentClient,
              riskFlags,
              topics,
              nextSteps,
              talkTimeBalance: { client: talkTimeClient, team: talkTimeTeam },
            },
          })
          .eq('id', projectId);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Webhook processed',
        projectId,
        clientId,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Webhook error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
