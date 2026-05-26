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

// Global mock database for Jira Sandbox
const mockJiraDb: Record<string, { summary: string; status: string; assigneeName: string; projectManager?: string; functionalAnalyst?: string; priority: string; dueDate?: string; risk?: string; marketSegment?: string; created?: string }> = {
  'PROJ-101': { summary: 'Initial workspace preparation and DB handshake', status: 'In Progress', assigneeName: 'Damian Ortiz', projectManager: 'Damian Ortiz', functionalAnalyst: 'Jane Smith', priority: 'Low', dueDate: '2026-06-15', risk: 'Low', marketSegment: 'Mid-Market', created: '2026-05-10T12:00:00.000Z' },
  'PROJ-102': { summary: 'Customer API design and onboarding parameters', status: 'Code Review', assigneeName: 'Jane Smith', projectManager: 'Jane Smith', functionalAnalyst: 'Bob Johnson', priority: 'Medium', dueDate: '2026-06-30', risk: 'Medium', marketSegment: 'Enterprise', created: '2026-04-20T10:30:00.000Z' },
  'PROJ-103': { summary: 'Security review & compliance audit checklist', status: 'Blocked', assigneeName: 'Bob Johnson', projectManager: 'Bob Johnson', functionalAnalyst: 'Jane Smith', priority: 'High', dueDate: '2026-05-28', risk: 'High', marketSegment: 'Enterprise', created: '2026-05-01T09:15:00.000Z' },
  'PROJ-104': { summary: 'Production load testing and telemetry integration', status: 'To Do', assigneeName: 'Alice Williams', projectManager: 'Alice Williams', functionalAnalyst: 'Bob Johnson', priority: 'Low', dueDate: '2026-07-10', risk: 'Low', marketSegment: 'Mid-Market', created: '2026-05-12T14:45:00.000Z' },
  'PROJ-105': { summary: 'Enterprise single-sign-on setup and SAML assertion', status: 'Done', assigneeName: 'David Miller', projectManager: 'David Miller', functionalAnalyst: 'Alice Williams', priority: 'High', dueDate: '2026-05-20', risk: 'Medium', marketSegment: 'Enterprise', created: '2026-03-15T08:00:00.000Z' },
};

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
          const overrideRisk = req.query.riskO ? String(req.query.riskO).toLowerCase().trim() : '';
          const overrideSize = req.query.sizeO ? String(req.query.sizeO).toLowerCase().trim() : '';

          let projectManagerFieldKey: string | null = null;
          let functionalAnalystFieldKey: string | null = null;
          let riskFieldKey: string | null = req.query.riskO ? String(req.query.riskO) : null;
          let marketSegmentFieldKey: string | null = req.query.sizeO ? String(req.query.sizeO) : null;

          if (data.names) {
            for (const [key, value] of Object.entries(data.names)) {
              const valStr = String(value).toLowerCase().trim();
              if (valStr === 'project manager') {
                projectManagerFieldKey = key;
              } else if (valStr === 'functional analyst') {
                functionalAnalystFieldKey = key;
              } else if (!overrideRisk && (valStr === 'risk' || valStr === 'risk level' || valStr === 'risklevel')) {
                riskFieldKey = key;
              } else if (!overrideSize && (valStr === 'market segment' || valStr === 'marketsegment' || valStr === 'segment' || valStr === 'client size')) {
                marketSegmentFieldKey = key;
              } else if (overrideRisk && (key.toLowerCase() === overrideRisk || valStr === overrideRisk)) {
                riskFieldKey = key;
              } else if (overrideSize && (key.toLowerCase() === overrideSize || valStr === overrideSize)) {
                marketSegmentFieldKey = key;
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

          let riskValue = 'Medium';
          if (riskFieldKey && data.fields?.[riskFieldKey]) {
            const riskFieldVal = data.fields[riskFieldKey];
            if (riskFieldVal && typeof riskFieldVal === 'object') {
              riskValue = riskFieldVal.value || riskFieldVal.name || 'Medium';
            } else if (typeof riskFieldVal === 'string') {
              riskValue = riskFieldVal;
            }
          }

          let marketSegmentValue = 'Mid-Market';
          if (marketSegmentFieldKey && data.fields?.[marketSegmentFieldKey]) {
            const msFieldVal = data.fields[marketSegmentFieldKey];
            if (msFieldVal && typeof msFieldVal === 'object') {
              marketSegmentValue = msFieldVal.value || msFieldVal.name || 'Mid-Market';
            } else if (typeof msFieldVal === 'string') {
              marketSegmentValue = msFieldVal;
            }
          }

          const createdDate = data.fields?.created || null;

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
            url: issueUrl,
            risk: riskValue,
            marketSegment: marketSegmentValue,
            created: createdDate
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
    const mockTicket = mockJiraDb[cleanKey] || {
      summary: `Automated Ticket sync for ${cleanKey}`,
      status: 'In Progress',
      assigneeName: 'Damian PM',
      projectManager: 'Damian PM',
      functionalAnalyst: 'Alice Williams',
      priority: 'P2 - Medium',
      dueDate: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0],
      risk: 'Medium',
      marketSegment: 'Mid-Market',
      created: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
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
      url: `https://gappify.atlassian.net/browse/${cleanKey}`,
      risk: mockTicket.risk || 'Medium',
      marketSegment: mockTicket.marketSegment || 'Mid-Market',
      created: mockTicket.created || new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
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

// Jira Reverse Sync Endpoint (Push to Jira)
app.post('/api/jira/issue/:key', async (req, res) => {
  try {
    const { key } = req.params;
    const { field, value } = req.body;
    const cleanKey = key ? String(key).toUpperCase().trim() : '';
    console.log(`POST /api/jira/issue/${cleanKey} - Received reverse sync request`, { field, value });

    if (!cleanKey) {
      return res.status(400).json({ error: 'Bad Request', message: 'Jira key is required.' });
    }

    const jiraUrl = process.env.JIRA_INSTANCE_URL;
    const jiraUser = process.env.JIRA_USER_EMAIL;
    const jiraToken = process.env.JIRA_API_TOKEN;

        let isExternalSuccess = false;
        let externalError: any = null;

        if (jiraUrl && jiraUser && jiraToken) {
          try {
            console.log(`Jira credentials found. Attempting real JIRA update for ${cleanKey}...`);
            const domain = jiraUrl.replace(/^https?:\/\//i, '').split('/')[0];
            const authHeader = 'Basic ' + Buffer.from(`${jiraUser}:${jiraToken}`).toString('base64');

            const overrideRisk = req.query.riskO ? String(req.query.riskO) : '';
            const overrideSize = req.query.sizeO ? String(req.query.sizeO) : '';

            const putData: any = { fields: {} };
            // Map RTP fields to Jira fields or description logs
            if (field === 'status' || field === 'stage') {
              // Status in Jira is usually transition-based, update description as fall-through track
              putData.fields.description = `[RTP Align] Project stage synchronized to: ${value}`;
            } else if (field === 'projectManager') {
              // For Jira Cloud API v3, it requires accountId instead of name/userName.
              // We pass it to accountId, which means the 'jiraName' field in team members must contain the Atlassian accountId.
              putData.fields.assignee = { accountId: value };
            } else if (field === 'risk' || field === 'riskLevel') {
              if (overrideRisk && overrideRisk.startsWith('customfield_')) {
                putData.fields[overrideRisk] = { value: value };
              } else {
                putData.fields.priority = { name: value };
              }
            } else if (field === 'marketSegment' || field === 'clientSize') {
              if (overrideSize && overrideSize.startsWith('customfield_')) {
                putData.fields[overrideSize] = { value: value };
              } else {
                putData.fields.description = `[RTP Align] Client Size/Segment aligned to: ${value}`;
              }
            } else if (field === 'functionalAnalyst') {
              // We don't know the exact custom field for FA, usually we'd pass it in if configured, but let's append to description or generic
              putData.fields.description = `[RTP Align] Functional Analyst synchronized to: ${value}`;
            } else {
              putData.fields[field] = value;
            }

            const requestBody = JSON.stringify(putData);

            const responseData = await new Promise<any>((resolve, reject) => {
              const options = {
                hostname: domain,
                path: `/rest/api/3/issue/${cleanKey}`,
                method: 'PUT',
                headers: {
                  'Authorization': authHeader,
                  'Accept': 'application/json',
                  'Content-Type': 'application/json',
                  'User-Agent': 'node.js/resource-tracker-program',
                  'Content-Length': Buffer.byteLength(requestBody)
                }
              };

              const req = https.request(options, (res) => {
                let body = '';
                res.on('data', (chunk) => { body += chunk; });
                res.on('end', () => {
                  resolve({
                    statusCode: res.statusCode || 204,
                    body
                  });
                });
              });

              req.on('error', (err) => { reject(err); });
              req.write(requestBody);
              req.end();
            });

            console.log(`JIRA API PUT response status code: ${responseData.statusCode}`);
            if (responseData.statusCode === 204 || responseData.statusCode === 200) {
               isExternalSuccess = true;
               return res.json({ message: `Successfully pushed update to Jira Issue ${cleanKey}.`, ...putData });
            } else {
               console.error('External JIRA write failed:', responseData.body);
               externalError = responseData.body;
               return res.status(responseData.statusCode).json({ error: 'Jira API Error', message: `Jira returned status ${responseData.statusCode}: ${responseData.body}` });
            }
          } catch (err: any) {
            console.error('External JIRA write failed:', err.message);
            return res.status(500).json({ error: 'Internal Server Error', message: err.message });
          }
        }

        if (!isExternalSuccess && !jiraUrl) {
      console.log(`Applying simulated update to mock sandbox for ${cleanKey}`);
      // Fallback to local sandbox mock update
      if (!mockJiraDb[cleanKey]) {
        mockJiraDb[cleanKey] = {
          summary: `Automated Ticket sync for ${cleanKey}`,
          status: 'In Progress',
          assigneeName: 'Damian PM',
          projectManager: 'Damian PM',
          functionalAnalyst: 'Alice Williams',
          priority: 'P2 - Medium',
          dueDate: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0],
          risk: 'Medium',
          marketSegment: 'Mid-Market',
          created: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
        };
      }
      
      const m = mockJiraDb[cleanKey];
      
      if (field === 'status' || field === 'stage') {
        m.status = value;
      } else if (field === 'projectManager') {
        m.projectManager = value;
        m.assigneeName = value; // assuming PM is assignee
      } else if (field === 'functionalAnalyst') {
        m.functionalAnalyst = value;
      } else if (field === 'risk' || field === 'riskLevel') {
        m.risk = value;
        m.priority = value;
      } else if (field === 'marketSegment' || field === 'clientSize') {
        m.marketSegment = value;
      } else if (field === 'created' || field === 'projectStartDate') {
        m.created = new Date(value).toISOString();
      }

      mockJiraDb[cleanKey] = m;
    }

    // Always return success with the synced values back to client
    return res.json({
      success: true,
      key: cleanKey,
      field,
      value,
      message: `Simulated alignment pushed to Jira Ticket ${cleanKey}. Field "${field}" updated to "${value}".`
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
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
