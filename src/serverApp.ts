import express from 'express';
import cors from 'cors';
import https from 'https';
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
      try {
        console.log(`Jira credentials found. Fetching issue ${cleanKey} from ${jiraUrl}...`);
        const domain = jiraUrl.replace(/^https?:\/\//i, '').split('/')[0];
        const authHeader = 'Basic ' + Buffer.from(`${jiraUser}:${jiraToken}`).toString('base64');

        interface HttpsResult {
          statusCode: number;
          body: string;
        }

        const responseData = await new Promise<HttpsResult>((resolve, reject) => {
          const options = {
            hostname: domain,
            path: `/rest/api/3/issue/${cleanKey}?expand=names`,
            method: 'GET',
            headers: {
              'Authorization': authHeader,
              'Accept': 'application/json',
              'User-Agent': 'node.js/resource-tracker-program'
            }
          };

          const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => { body += chunk; });
            res.on('end', () => {
              resolve({
                statusCode: res.statusCode || 200,
                body
              });
            });
          });

          req.on('error', (err) => {
            reject(err);
          });

          req.setTimeout(5000, () => {
            req.destroy();
            reject(new Error('Jira API request timeout after 5000ms'));
          });

          req.end();
        });

        if (responseData.statusCode >= 200 && responseData.statusCode < 300) {
          const data = JSON.parse(responseData.body);
          const summary = data.fields?.summary || '';
          const status = data.fields?.status?.name || 'In Progress';
          const assigneeName = data.fields?.assignee?.displayName || 'Unassigned';
          const priority = data.fields?.priority?.name || 'Medium';
          const dueDate = data.fields?.duedate || null;

          // Resolve Custom Fields
          let projectManagerFieldKey: string | null = null;
          let functionalAnalystFieldKey: string | null = null;

          if (data.names) {
            for (const [key, value] of Object.entries(data.names)) {
              const valStr = String(value).toLowerCase().trim();
              if (valStr === 'project manager') {
                projectManagerFieldKey = key;
              } else if (valStr === 'functional analyst') {
                functionalAnalystFieldKey = key;
              }
            }
          }

          let pmName = 'Unassigned';
          if (projectManagerFieldKey && data.fields?.[projectManagerFieldKey]) {
            const pmFieldVal = data.fields[projectManagerFieldKey];
            if (pmFieldVal && typeof pmFieldVal === 'object') {
              pmName = pmFieldVal.displayName || pmFieldVal.name || pmFieldVal.value || 'Unassigned';
            } else if (typeof pmFieldVal === 'string') {
              pmName = pmFieldVal;
            }
          } else {
            pmName = assigneeName;
          }

          let faName = 'Unassigned';
          if (functionalAnalystFieldKey && data.fields?.[functionalAnalystFieldKey]) {
            const faFieldVal = data.fields[functionalAnalystFieldKey];
            if (faFieldVal && typeof faFieldVal === 'object') {
              faName = faFieldVal.displayName || faFieldVal.name || faFieldVal.value || 'Unassigned';
            } else if (typeof faFieldVal === 'string') {
              faName = faFieldVal;
            }
          }

          // Build Jira web link
          const issueUrl = `${jiraUrl.replace(/\/$/, '')}/browse/${cleanKey}`;

          return res.json({
            key: cleanKey,
            summary,
            status,
            assigneeName,
            projectManager: pmName,
            functionalAnalyst: faName,
            priority,
            dueDate,
            lastSyncedAt: new Date().toISOString(),
            isMocked: false,
            url: issueUrl
          });
        } else {
          console.warn(`Jira API returned status ${responseData.statusCode} for ${cleanKey}. Falling back to simulation mode.`);
        }
      } catch (err: any) {
        const errMsg = err && typeof err === 'object' ? (err.message || String(err)) : String(err);
        console.error(`Failed to fetch from real Jira: ${errMsg}. Falling back to simulation.`);
      }
    }

    // Default high-fidelity sandbox fallback
    const mockDb: Record<string, { summary: string; status: string; assigneeName: string; projectManager?: string; functionalAnalyst?: string; priority: string; dueDate?: string }> = {
      'PROJ-101': { summary: 'Initial workspace preparation and DB handshake', status: 'In Progress', assigneeName: 'Damian Ortiz', projectManager: 'Damian Ortiz', functionalAnalyst: 'Jane Smith', priority: 'P1 - Low', dueDate: '2026-06-15' },
      'PROJ-102': { summary: 'Customer API design and onboarding parameters', status: 'Code Review', assigneeName: 'Jane Smith', projectManager: 'Jane Smith', functionalAnalyst: 'Bob Johnson', priority: 'P2 - Medium', dueDate: '2026-06-30' },
      'PROJ-103': { summary: 'Security review & compliance audit checklist', status: 'Blocked', assigneeName: 'Bob Johnson', projectManager: 'Bob Johnson', functionalAnalyst: 'Jane Smith', priority: 'High', dueDate: '2026-05-28' },
      'PROJ-104': { summary: 'Production load testing and telemetry integration', status: 'To Do', assigneeName: 'Alice Williams', projectManager: 'Alice Williams', functionalAnalyst: 'Bob Johnson', priority: 'P1 - Low', dueDate: '2026-07-10' },
      'PROJ-105': { summary: 'Enterprise single-sign-on setup and SAML assertion', status: 'Done', assigneeName: 'David Miller', projectManager: 'David Miller', functionalAnalyst: 'Alice Williams', priority: 'High', dueDate: '2026-05-20' },
    };

    const mockTicket = mockDb[cleanKey] || {
      summary: `Automated Ticket sync for ${cleanKey}`,
      status: 'In Progress',
      assigneeName: 'Damian PM',
      projectManager: 'Damian PM',
      functionalAnalyst: 'Alice Williams',
      priority: 'P2 - Medium',
      dueDate: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0]
    };

    res.json({
      key: cleanKey,
      summary: mockTicket.summary,
      status: mockTicket.status,
      assigneeName: mockTicket.assigneeName,
      projectManager: mockTicket.projectManager,
      functionalAnalyst: mockTicket.functionalAnalyst,
      priority: mockTicket.priority,
      dueDate: mockTicket.dueDate,
      lastSyncedAt: new Date().toISOString(),
      isMocked: true,
      url: `https://gappify.atlassian.net/browse/${cleanKey}`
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
