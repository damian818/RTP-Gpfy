import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

let supabaseClient: any = null;

function getSupabase() {
  if (!supabaseClient) {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) {
      throw new Error('Supabase URL and Anon Key are required environment variables.');
    }
    supabaseClient = createClient(url, key);
  }
  return supabaseClient;
}

// Test connection on startup in a non-blocking way
(async () => {
  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) {
      console.warn('Supabase credentials missing. Postponing connection test.');
      return;
    }
    const { error } = await getSupabase().from('app_state').select('id').limit(1);
    if (error) {
      console.error('Supabase connection test failed:', error.message);
    } else {
      console.log('Supabase connection test successful.');
    }
  } catch (err: any) {
    console.error('Supabase promise rejected on startup:', err?.message || err);
  }
})();

const app = express();

app.use(cors());
app.use(express.json());

// Supabase API routes
app.get('/api/data', async (req, res) => {
  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) {
      return res.status(500).json({ error: 'Supabase configuration missing', details: 'VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY not set' });
    }

    console.log('GET /api/data - Fetching from Supabase...');
    const { data, error } = await getSupabase()
      .from('app_state')
      .select('team, projects, matrix')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      console.error('Supabase GET Error:', error);
      return res.status(400).json({ 
        error: 'Supabase Error',
        message: error.message, 
        details: error.details 
      });
    }
    res.json(data || { team: [], projects: [], matrix: [] });
  } catch (error: any) {
    console.error('Server GET Exception:', error);
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
});

// Jira API Proxy / Sandbox Simulator Route
app.get('/api/jira/issue/:key', async (req, res) => {
  try {
    const { key } = req.params;
    const cleanKey = key ? String(key).toUpperCase().trim() : '';
    console.log(`GET /api/jira/issue/${cleanKey} - Request received`);

    if (!cleanKey) {
      return res.status(400).json({ error: 'Bad Request', message: 'Jira key is required.' });
    }

    const jiraUrl = process.env.JIRA_INSTANCE_URL;
    const jiraUser = process.env.JIRA_USER_EMAIL;
    const jiraToken = process.env.JIRA_API_TOKEN;

    // Try actual external request if configured properly
    if (jiraUrl && jiraUser && jiraToken) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5-second timeout to prevent serverless hanging
      
      try {
        console.log(`Jira credentials found. Fetching issue ${cleanKey} from ${jiraUrl}...`);
        const domain = jiraUrl.replace(/^https?:\/\//i, '').split('/')[0];
        const apiUrl = `https://${domain}/rest/api/3/issue/${cleanKey}`;
        
        // Base64 encoding fully safe for different Node and Edge environments
        let authHeader = '';
        if (typeof Buffer !== 'undefined') {
          authHeader = 'Basic ' + Buffer.from(`${jiraUser}:${jiraToken}`).toString('base64');
        } else if (typeof btoa === 'function') {
          authHeader = 'Basic ' + btoa(`${jiraUser}:${jiraToken}`);
        } else {
          throw new Error('Environment has neither Buffer nor btoa for base64 encoding');
        }

        const fetchFn = typeof globalThis.fetch === 'function' ? globalThis.fetch : null;
        if (!fetchFn) {
          throw new Error('Native fetch is not supported in this runtime. Falling back to mock simulation.');
        }

        const response = await fetchFn(apiUrl, {
          method: 'GET',
          headers: {
            'Authorization': authHeader,
            'Accept': 'application/json'
          },
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data: any = await response.json();
          const summary = data.fields?.summary || '';
          const status = data.fields?.status?.name || 'In Progress';
          const assigneeName = data.fields?.assignee?.displayName || 'Unassigned';
          const priority = data.fields?.priority?.name || 'Medium';
          const dueDate = data.fields?.duedate || null;

          return res.json({
            key: cleanKey,
            summary,
            status,
            assigneeName,
            priority,
            dueDate,
            lastSyncedAt: new Date().toISOString(),
            isMocked: false
          });
        } else {
          console.warn(`Jira API returned status ${response.status} for ${cleanKey}. Falling back to simulation mode.`);
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        const errMsg = err && typeof err === 'object' ? (err.message || String(err)) : String(err);
        console.error(`Failed to fetch from real Jira: ${errMsg}. Falling back to simulation.`);
      }
    }

    // Default high-fidelity sandbox fallback
    const mockDb: Record<string, { summary: string; status: string; assigneeName: string; priority: string; dueDate?: string }> = {
      'PROJ-101': { summary: 'Initial workspace preparation and DB handshake', status: 'In Progress', assigneeName: 'Damian PM', priority: 'High', dueDate: '2026-06-15' },
      'PROJ-102': { summary: 'Customer API design and onboarding parameters', status: 'Code Review', assigneeName: 'Jane Smith', priority: 'Medium', dueDate: '2026-06-30' },
      'PROJ-103': { summary: 'Security review & compliance audit checklist', status: 'Blocked', assigneeName: 'Bob Johnson', priority: 'Critical', dueDate: '2026-05-28' },
      'PROJ-104': { summary: 'Production load testing and telemetry integration', status: 'To Do', assigneeName: 'Alice Williams', priority: 'Low', dueDate: '2026-07-10' },
      'PROJ-105': { summary: 'Enterprise single-sign-on setup and SAML assertion', status: 'Done', assigneeName: 'David Miller', priority: 'High', dueDate: '2026-05-20' },
    };

    const mockTicket = mockDb[cleanKey] || {
      summary: `Automated Ticket sync for ${cleanKey}`,
      status: 'In Progress',
      assigneeName: 'Damian PM',
      priority: 'Medium',
      dueDate: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0]
    };

    res.json({
      key: cleanKey,
      summary: mockTicket.summary,
      status: mockTicket.status,
      assigneeName: mockTicket.assigneeName,
      priority: mockTicket.priority,
      dueDate: mockTicket.dueDate,
      lastSyncedAt: new Date().toISOString(),
      isMocked: true
    });
  } catch (error: any) {
    const errorMsg = error && typeof error === 'object' ? (error.message || String(error)) : String(error);
    const errorStack = error && typeof error === 'object' ? error.stack : undefined;
    console.error('Server Jira fetch Exception:', errorMsg);
    res.status(500).json({ 
      error: 'Internal Server Error', 
      message: errorMsg,
      stack: errorStack,
      diagnostics: {
        hasJiraUrl: !!process.env.JIRA_INSTANCE_URL,
        hasJiraUser: !!process.env.JIRA_USER_EMAIL,
        hasJiraToken: !!process.env.JIRA_API_TOKEN,
        nodeVersion: process.version,
        env: process.env.NODE_ENV || 'not-specified'
      }
    });
  }
});

app.post('/api/save', async (req, res) => {
  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) {
      return res.status(500).json({ error: 'Supabase configuration missing' });
    }

    const { team, projects, matrix } = req.body;
    console.log('POST /api/save - Saving data to Supabase...', { teamSize: team?.length });

    const { error } = await getSupabase()
      .from('app_state')
      .upsert({ 
        id: 1, 
        team, 
        projects, 
        matrix,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

    if (error) {
      console.error('Supabase POST Error:', error);
      return res.status(error.code === 'PGRST116' ? 404 : 400).json({ 
        error: 'Supabase Save Error',
        message: error.message, 
        details: error.details,
        hint: error.hint
      });
    }
    console.log('POST /api/save - Success');
    res.json({ success: true });
  } catch (error: any) {
    console.error('Server POST Exception:', error);
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
});

app.post('/api/auth/google/token', async (req, res) => {
  try {
    const { code, client_id, client_secret, redirect_uri } = req.body;
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id,
        client_secret,
        redirect_uri,
        grant_type: 'authorization_code'
      })
    });
    const data = await tokenResponse.json();
    res.json(data);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get(['/oauth-callback', '/oauth-callback/'], (req, res) => {
  res.send(`
    <html>
      <body>
        <script>
          if (window.opener) {
            const code = new URLSearchParams(window.location.search).get('code');
            window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', code }, '*');
            window.close();
          } else {
            window.location.href = '/';
          }
        </script>
        <p>Authentication successful. This window should close automatically.</p>
      </body>
    </html>
  `);
});

export default app;
