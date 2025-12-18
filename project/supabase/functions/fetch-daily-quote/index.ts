import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const today = new Date().toISOString().split('T')[0];

    // Check if we already have a quote for today
    const { data: existingQuote } = await supabase
      .from('daily_quotes')
      .select('*')
      .eq('date_shown', today)
      .maybeSingle();

    if (existingQuote) {
      return new Response(
        JSON.stringify(existingQuote),
        {
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        }
      );
    }

    // Fetch a new quote from ZenQuotes API
    const quoteResponse = await fetch('https://zenquotes.io/api/today');
    const quoteData = await quoteResponse.json();

    if (!quoteData || quoteData.length === 0) {
      throw new Error('Failed to fetch quote');
    }

    const quote = quoteData[0];

    // Store the quote in the database
    const { data: newQuote, error } = await supabase
      .from('daily_quotes')
      .insert({
        quote: quote.q,
        author: quote.a,
        date_shown: today,
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return new Response(
      JSON.stringify(newQuote),
      {
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      }
    );
  } catch (error) {
    console.error('Error fetching daily quote:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      }
    );
  }
});