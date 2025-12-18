import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface AvomaCall {
  external_id?: string;
  user_email?: string;
  organization?: string;
  state?: string;
  frm?: string;
  frm_name?: string;
  to?: string;
  to_name?: string;
  start_at?: string;
  end_at?: string;
  recording_url?: string;
  direction?: string;
  answered?: boolean;
  additional_details?: any;
  meeting?: any;
  is_voicemail?: boolean;
  source?: string;
  crm_association?: any;
  subject?: string;
  meeting_purpose_uuid?: string;
  meeting_outcome_uuid?: string;
  [key: string]: any;
}

function extractRiskFlags(call: AvomaCall): string[] {
  const risks: string[] = [];
  const text = JSON.stringify(call).toLowerCase();
  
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
  
  if (call.additional_details?.risks && Array.isArray(call.additional_details.risks)) {
    risks.push(...call.additional_details.risks);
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
    const avomaApiKey = Deno.env.get('AVOMA_API_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const authHeader = req.headers.get('Authorization')!;
    
    const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: {
        headers: { Authorization: authHeader },
      },
    });

    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!avomaApiKey) {
      return new Response(
        JSON.stringify({ error: 'Avoma API key not configured. Please set AVOMA_API_KEY in Supabase Edge Function secrets.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { startDate, endDate, limit = 50 } = await req.json().catch(() => ({}));

    if (!startDate || !endDate) {
      return new Response(
        JSON.stringify({ error: 'Both startDate and endDate are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const queryParams = new URLSearchParams();
    queryParams.append('from_date', startDate);
    queryParams.append('to_date', endDate);
    queryParams.append('limit', limit.toString());

    const avomaUrl = `https://api.avoma.com/v1/calls?${queryParams.toString()}`;
    console.log('Calling Avoma API:', avomaUrl);

    const avomaResponse = await fetch(avomaUrl, {
      headers: {
        'Authorization': `Bearer ${avomaApiKey}`,
        'Content-Type': 'application/json',
      },
    });

    console.log('Avoma response status:', avomaResponse.status);

    if (!avomaResponse.ok) {
      const errorText = await avomaResponse.text();
      console.error('Avoma API error response:', errorText);
      
      let errorMessage = `Avoma API error: ${avomaResponse.statusText} (${avomaResponse.status})`;
      
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage += ` - ${JSON.stringify(errorJson)}`;
      } catch {
        if (errorText) {
          errorMessage += ` - ${errorText}`;
        }
      }
      
      return new Response(
        JSON.stringify({ 
          error: errorMessage,
          debug: {
            url: avomaUrl,
            status: avomaResponse.status,
            statusText: avomaResponse.statusText,
            response: errorText
          }
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    const avomaResponseData = await avomaResponse.json();
    
    let avomaCalls: AvomaCall[] = [];
    
    if (Array.isArray(avomaResponseData)) {
      avomaCalls = avomaResponseData;
    } else if (avomaResponseData.data && Array.isArray(avomaResponseData.data)) {
      avomaCalls = avomaResponseData.data;
    } else if (avomaResponseData.results && Array.isArray(avomaResponseData.results)) {
      avomaCalls = avomaResponseData.results;
    } else if (avomaResponseData.calls && Array.isArray(avomaResponseData.calls)) {
      avomaCalls = avomaResponseData.calls;
    } else {
      return new Response(
        JSON.stringify({ 
          error: 'Unexpected response format from Avoma API',
          responseStructure: JSON.stringify(avomaResponseData).substring(0, 1000)
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }
    
    console.log(`Received ${avomaCalls.length} calls from Avoma`);
    
    const results = {
      total: avomaCalls.length,
      imported: 0,
      skipped: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const call of avomaCalls) {
      try {
        const callId = call.external_id;
        
        if (!callId) {
          results.errors.push(`Call missing external_id`);
          continue;
        }

        const { data: existing } = await supabase
          .from('avoma_calls')
          .select('id')
          .eq('avoma_call_id', callId)
          .maybeSingle();

        if (existing) {
          results.skipped++;
          continue;
        }

        const sentimentClient = call.additional_details?.sentiment?.client || 
                                call.additional_details?.sentiment?.overall || 
                                'neutral';
        const sentimentTeam = call.additional_details?.sentiment?.team || 'neutral';
        const sentimentTrend = call.additional_details?.sentiment?.trend || 'stable';
        const talkTimeClient = call.additional_details?.talkTime?.clientPercentage || 50;
        const talkTimeTeam = call.additional_details?.talkTime?.teamPercentage || 50;
        const riskFlags = extractRiskFlags(call);
        const topics = call.additional_details?.topics || [];
        const nextSteps = call.additional_details?.actionItems || [];

        const clientEmail = call.to || call.frm;
        const clientName = call.to_name || call.frm_name;

        let projectId: string | null = null;
        let clientId: string | null = null;

        if (clientEmail) {
          const email = clientEmail.toLowerCase();
          const domain = email.split('@')[1];
          
          if (domain) {
            const { data: client } = await supabase
              .from('clients')
              .select('id')
              .or(`primary_contact_email.ilike.%${domain}%,primary_contact_email.ilike.%${email}%`)
              .maybeSingle();

            if (client) {
              clientId = client.id;
              
              const { data: project } = await supabase
                .from('projects')
                .select('id')
                .eq('client_id', client.id)
                .in('status', ['open', 'in_progress'])
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

              if (project) {
                projectId = project.id;
              }
            }
          }
        }

        const timestamp = call.start_at || new Date().toISOString();

        const { error: insertError } = await supabase.from('avoma_calls').insert({
          avoma_call_id: callId,
          project_id: projectId,
          client_id: clientId,
          timestamp: timestamp,
          sentiment_client: sentimentClient,
          sentiment_team: sentimentTeam,
          talk_time_client_percentage: talkTimeClient,
          talk_time_team_percentage: talkTimeTeam,
          risk_flags: riskFlags,
          topics: topics,
          next_steps: nextSteps,
          raw_json: call,
        });

        if (insertError) throw insertError;

        results.imported++;

        if (clientId) {
          const { data: clientCalls } = await supabase
            .from('avoma_calls')
            .select('*')
            .eq('client_id', clientId)
            .order('timestamp', { ascending: false });

          if (clientCalls && clientCalls.length > 0) {
            const totalCalls = clientCalls.length;
            const lastCallDate = clientCalls[0].timestamp;

            const sentimentScores = clientCalls.map(c => {
              if (c.sentiment_client === 'positive') return 80;
              if (c.sentiment_client === 'negative') return 30;
              return 50;
            });
            const avgSentimentScore = Math.round(
              sentimentScores.reduce((a, b) => a + b, 0) / sentimentScores.length
            );

            const allRiskFlags = clientCalls.flatMap(c => c.risk_flags || []);
            const uniqueRisks = [...new Set(allRiskFlags)];
            const avgRiskScore = Math.max(0, 100 - uniqueRisks.length * 8);

            const avgTalkTimeClient = Math.round(
              clientCalls.reduce((sum, c) => sum + (c.talk_time_client_percentage || 50), 0) / totalCalls
            );
            const avgTalkTimeTeam = Math.round(
              clientCalls.reduce((sum, c) => sum + (c.talk_time_team_percentage || 50), 0) / totalCalls
            );
            const avgEngagementScore = avgTalkTimeClient;

            const daysSinceLastCall = Math.floor(
              (new Date().getTime() - new Date(lastCallDate).getTime()) / (1000 * 60 * 60 * 24)
            );

            const recentSentiments = clientCalls.slice(0, 5).map(c => c.sentiment_client);
            const positiveCount = recentSentiments.filter(s => s === 'positive').length;
            const negativeCount = recentSentiments.filter(s => s === 'negative').length;

            let sentimentTrend = 'stable';
            if (positiveCount > negativeCount + 1) sentimentTrend = 'improving';
            if (negativeCount > positiveCount + 1) sentimentTrend = 'declining';

            const clientHealthResult = computeHealthScore({
              sentimentClient: clientCalls[0].sentiment_client || 'neutral',
              sentimentTrend,
              riskFlags: uniqueRisks,
              talkTimeClient: avgTalkTimeClient,
              talkTimeTeam: avgTalkTimeTeam,
              nextMeetingScheduled: false,
              daysSinceLastCall,
            });

            const { data: client } = await supabase
              .from('clients')
              .select('manual_health_status')
              .eq('id', clientId)
              .maybeSingle();

            if (client && !client.manual_health_status) {
              await supabase
                .from('clients')
                .update({
                  system_health_score: clientHealthResult.score,
                  system_health_status: clientHealthResult.status,
                  last_system_health_update: new Date().toISOString(),
                  avoma_sentiment_score: avgSentimentScore,
                  avoma_risk_score: avgRiskScore,
                  avoma_engagement_score: avgEngagementScore,
                  total_calls: totalCalls,
                  last_call_date: lastCallDate,
                  avg_talk_time_client: avgTalkTimeClient,
                  avg_talk_time_team: avgTalkTimeTeam,
                  avoma_metrics: {
                    recentSentiment: clientCalls[0].sentiment_client,
                    sentimentTrend,
                    uniqueRiskFlags: uniqueRisks,
                    topTopics: [...new Set(clientCalls.flatMap(c => c.topics || []))].slice(0, 10),
                    recentNextSteps: clientCalls.slice(0, 3).flatMap(c => c.next_steps || []),
                  },
                })
                .eq('id', clientId);
            }
          }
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
            nextMeetingScheduled: call.additional_details?.nextMeetingScheduled || false,
            daysSinceLastCall,
          });

          const { data: project } = await supabase
            .from('projects')
            .select('manual_health_status')
            .eq('id', projectId)
            .maybeSingle();

          if (project && !project.manual_health_status) {
            await supabase
              .from('projects')
              .update({
                system_health_score: healthResult.score,
                system_health_status: healthResult.status,
                last_system_health_update: new Date().toISOString(),
                avoma_sentiment_score: sentimentClient === 'positive' ? 80 : sentimentClient === 'negative' ? 30 : 50,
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

            results.updated++;
          }
        }
      } catch (error) {
        console.error(`Error processing call ${call?.external_id}:`, error);
        results.errors.push(`Call ${call?.external_id}: ${error.message}`);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        results,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Import error:', error);
    return new Response(
      JSON.stringify({ 
        error: error.message,
        stack: error.stack 
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
