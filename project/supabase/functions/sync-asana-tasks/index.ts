import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  const debugLogs: string[] = [];
  const log = (message: string) => {
    console.log(message);
    debugLogs.push(message);
  };

  try {
    log('Starting Asana sync...');

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const jwt = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(jwt);

    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    log(`Authenticated user: ${user.id}`);

    const { data: credentials, error: credError } = await supabase
      .from('integration_credentials')
      .select('*')
      .eq('user_id', user.id)
      .eq('integration_name', 'ASANA')
      .maybeSingle();

    if (credError || !credentials) {
      log(`Asana credentials not found. Error: ${credError?.message || 'No credentials'}`);
      return new Response(
        JSON.stringify({ error: 'Asana not connected' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    log('Asana credentials found, starting sync...');

    let accessToken = credentials.access_token;
    if (new Date(credentials.token_expiry) < new Date()) {
      const clientId = Deno.env.get('VITE_ASANA_CLIENT_ID');
      const clientSecret = Deno.env.get('VITE_ASANA_CLIENT_SECRET');

      const refreshResponse = await fetch('https://app.asana.com/-/oauth_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: clientId!,
          client_secret: clientSecret!,
          refresh_token: credentials.refresh_token!,
        }).toString(),
      });

      if (!refreshResponse.ok) {
        return new Response(
          JSON.stringify({ error: 'Failed to refresh token' }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        );
      }

      const refreshData = await refreshResponse.json();
      accessToken = refreshData.access_token;

      await supabase
        .from('integration_credentials')
        .update({
          access_token: refreshData.access_token,
          refresh_token: refreshData.refresh_token,
          token_expiry: new Date(Date.now() + refreshData.expires_in * 1000).toISOString(),
        })
        .eq('user_id', user.id)
        .eq('integration_name', 'ASANA');
    }

    const workspacesResponse = await fetch('https://app.asana.com/api/1.0/workspaces', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    if (!workspacesResponse.ok) {
      const errorText = await workspacesResponse.text();
      return new Response(
        JSON.stringify({ error: 'Failed to fetch workspaces', details: errorText }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const workspacesData = await workspacesResponse.json();
    const workspaces = workspacesData.data;
    log(`Found ${workspaces.length} workspace(s)`);

    let totalTasksImported = 0;
    let totalProjectsImported = 0;
    let totalClientsCreated = 0;

    for (const workspace of workspaces) {
      log(`Processing workspace: ${workspace.name} (${workspace.gid})`);

      // Fetch projects directly from workspace
      const projectsResponse = await fetch(
        `https://app.asana.com/api/1.0/projects?workspace=${workspace.gid}&archived=false&limit=100`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
          },
        }
      );

      if (!projectsResponse.ok) {
        log(`Failed to fetch projects for workspace ${workspace.gid}: ${projectsResponse.status}`);
        continue;
      }

      const projectsData = await projectsResponse.json();
      const workspaceProjects = projectsData.data;
      log(`Found ${workspaceProjects.length} project(s) in workspace`);

      // Create a default client for this workspace
      const { data: client, error: clientError } = await supabase
        .from('clients')
        .upsert({
          user_id: user.id,
          name: workspace.name,
          external_id: workspace.gid,
        }, {
          onConflict: 'user_id,external_id',
        })
        .select()
        .single();

      if (clientError || !client) {
        log(`Failed to create/update client ${workspace.name}: ${clientError?.message}`);
        continue;
      }

      const clientId = client.id;
      totalClientsCreated++;
      log(`Created client: ${workspace.name}`);

      const projectsToInsert = [];
      const tasksToInsert = [];

      for (const workspaceProject of workspaceProjects) {
        try {
          log(`Processing project: ${workspaceProject.name}`);

          const projectDetailResponse = await fetch(
            `https://app.asana.com/api/1.0/projects/${workspaceProject.gid}`,
            {
              headers: {
                'Authorization': `Bearer ${accessToken}`,
              },
            }
          );

          if (!projectDetailResponse.ok) {
            log(`Failed to fetch project details for ${workspaceProject.gid}`);
            continue;
          }

          const projectDetail = await projectDetailResponse.json();
          const project = projectDetail.data;

          projectsToInsert.push({
            user_id: user.id,
            client_id: clientId,
            name: project.name,
            description: project.notes || '',
            status: project.completed ? 'COMPLETED' : 'IN_PROGRESS',
            health: 'GREEN',
            external_id: project.gid,
          });

          const tasksResponse = await fetch(
            `https://app.asana.com/api/1.0/tasks?project=${workspaceProject.gid}&opt_fields=name,completed,due_on,notes,gid&limit=100`,
            {
              headers: {
                'Authorization': `Bearer ${accessToken}`,
              },
            }
          );

          if (tasksResponse.ok) {
            const tasksData = await tasksResponse.json();
            const asanaTasks = tasksData.data;
            log(`Found ${asanaTasks.length} task(s) in project`);

            for (const task of asanaTasks) {
              tasksToInsert.push({
                user_id: user.id,
                client_id: clientId,
                title: task.name,
                description: task.notes || '',
                status: task.completed ? 'COMPLETED' : 'OPEN',
                due_date: task.due_on || null,
                source: 'ASANA',
                external_id: task.gid,
              });
            }
          }
        } catch (projectError) {
          log(`Error processing project ${workspaceProject.name}: ${projectError.message}`);
        }
      }

      if (projectsToInsert.length > 0) {
        log(`Bulk inserting ${projectsToInsert.length} projects...`);
        const { error: projectsError } = await supabase
          .from('projects')
          .upsert(projectsToInsert, {
            onConflict: 'user_id,external_id',
          });

        if (projectsError) {
          log(`Error bulk inserting projects: ${projectsError.message}`);
        } else {
          totalProjectsImported += projectsToInsert.length;
          log(`Successfully imported ${projectsToInsert.length} projects`);
        }
      }

      if (tasksToInsert.length > 0) {
        log(`Bulk inserting ${tasksToInsert.length} tasks...`);

        const batchSize = 500;
        for (let i = 0; i < tasksToInsert.length; i += batchSize) {
          const batch = tasksToInsert.slice(i, i + batchSize);
          const { error: tasksError } = await supabase
            .from('tasks')
            .upsert(batch, {
              onConflict: 'user_id,external_id',
            });

          if (tasksError) {
            log(`Error inserting batch ${i / batchSize + 1}: ${tasksError.message}`);
          } else {
            totalTasksImported += batch.length;
            log(`Inserted batch ${i / batchSize + 1} (${batch.length} tasks)`);
          }
        }
      }
    }

    log('Sync completed successfully');

    return new Response(
      JSON.stringify({
        success: true,
        tasksImported: totalTasksImported,
        projectsImported: totalProjectsImported,
        clientsCreated: totalClientsCreated,
        debugLogs,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Asana sync error:', error);
    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});