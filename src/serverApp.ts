import express from 'express';
import cors from 'cors';
import https from 'https';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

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

// Prevent any browser or intermediary caching for API requests
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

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

// ==========================================
// GAPPIFY IMPLEMENTATION TRACKER DATABASE SYSTEM
// ==========================================

function getWritablePath(filename: string): string {
  try {
    const testPath = path.join(process.cwd(), '.test_write');
    fs.writeFileSync(testPath, 'test');
    fs.unlinkSync(testPath);
    return path.join(process.cwd(), filename);
  } catch (e) {
    return path.join('/tmp', filename);
  }
}

const TRACKER_DB_PATH = getWritablePath('db_action_tracker.json');

const INITIAL_TRACKER_DB = {
  statuses: [
    { id: 'not_started', label: 'Not Started', color: '#64748B' },
    { id: 'in_progress', label: 'In Progress', color: '#06B6D4' },
    { id: 'on_hold', label: 'On Hold', color: '#F59E0B' },
    { id: 'completed', label: 'Completed', color: '#10B981' },
    { id: 'blocked', label: 'Blocked', color: '#EF4444' }
  ],
  customers: [
    { id: 'customer-acme', name: 'Acme Corp', domain: 'acme.com' },
    { id: 'customer-globex', name: 'Globex Corp', domain: 'globex.com' },
    { id: 'customer-umbrella', name: 'Umbrella Corp', domain: 'umbrella.com' }
  ],
  users: [
    { id: 'user-1', email: 'damian@gappify.com', name: 'Damian Ortiz', role: 'gappify_admin', customer_id: null },
    { id: 'user-2', email: 'santiago@gappify.com', name: 'Santiago PM', role: 'gappify_member', customer_id: null },
    { id: 'user-3', email: 'alice@acme.com', name: 'Alice Acme', role: 'customer_admin', customer_id: 'customer-acme' },
    { id: 'user-4', email: 'bob@globex.com', name: 'Bob Globex', role: 'customer_user', customer_id: 'customer-globex' }
  ],
  action_items: [
    { id: 'GAP-101', customer_id: 'customer-acme', title: 'Configure ERP general ledger mappings', description: 'Establish GL accounts mapping to ERP templates and review configurations with PM.', status: 'in_progress', priority: 'High', owner_name: 'Alice Acme', owner_email: 'alice@acme.com', deadline: '2026-07-15', jira_link: 'PROJ-101', created_at: '2026-05-10T12:00:00.000Z', updated_at: '2026-05-10T12:00:00.000Z' },
    { id: 'GAP-102', customer_id: 'customer-acme', title: 'Complete onboarding API sandbox handshake', description: 'Run sandbox data load and test connections with Gappify endpoints.', status: 'not_started', priority: 'Medium', owner_name: 'Alice Acme', owner_email: 'alice@acme.com', deadline: '2026-07-22', jira_link: 'PROJ-102', created_at: '2026-05-12T14:45:00.000Z', updated_at: '2026-05-12T14:45:00.000Z' },
    { id: 'GAP-103', customer_id: 'customer-globex', title: 'Complete compliance security review', description: 'Review data storage compliance check sheets and complete signature.', status: 'blocked', priority: 'Critical', owner_name: 'Bob Globex', owner_email: 'bob@globex.com', deadline: '2026-06-30', jira_link: 'PROJ-103', created_at: '2026-05-01T09:15:00.000Z', updated_at: '2026-05-01T09:15:00.000Z' },
    { id: 'GAP-104', customer_id: 'customer-umbrella', title: 'Deploy initial ERP workspace parameters', description: 'Prepare workspace environments and sync admin roles list.', status: 'completed', priority: 'Low', owner_name: 'Albert Umbrella', owner_email: 'albert@umbrella.com', deadline: '2026-06-15', jira_link: null, created_at: '2026-03-15T08:00:00.000Z', updated_at: '2026-03-15T08:00:00.000Z' }
  ],
  action_history: [] as any[],
  comments: [] as any[],
  audit_logs: [] as any[],
  notifications: [] as any[]
};

let trackerDbInMemory: any = null;
let loadTrackerDbPromise: Promise<any> | null = null;
let saveTimeout: NodeJS.Timeout | null = null;
let saveQueuePromise: Promise<any> = Promise.resolve();

async function loadTrackerDbFromSupabase(): Promise<any> {
  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (url && key) {
      const supabase = getSupabase();
      if (supabase) {
        const [res4, res5] = await Promise.all([
          supabase.from('app_state').select('*').eq('id', 4).maybeSingle(),
          supabase.from('app_state').select('*').eq('id', 5).maybeSingle()
        ]);

        const db = {
          statuses: INITIAL_TRACKER_DB.statuses,
          customers: INITIAL_TRACKER_DB.customers,
          users: INITIAL_TRACKER_DB.users,
          action_items: (res4.data && Array.isArray(res4.data.projects)) ? res4.data.projects : [...INITIAL_TRACKER_DB.action_items],
          action_history: (res4.data && Array.isArray(res4.data.history)) ? res4.data.history : [],
          comments: (res4.data && Array.isArray(res4.data.team)) ? res4.data.team : [],
          notifications: (res5.data && Array.isArray(res5.data.projects)) ? res5.data.projects : [],
          audit_logs: (res5.data && Array.isArray(res5.data.team)) ? res5.data.team : []
        };
        return db;
      }
    }
  } catch (err) {
    console.warn('Could not load tracker db from Supabase app_state:', err);
  }
  return null;
}

async function saveTrackerDbToSupabase(db: any): Promise<boolean> {
  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (url && key) {
      const supabase = getSupabase();
      if (supabase) {
        await Promise.all([
          supabase.from('app_state').upsert({
            id: 4,
            projects: db.action_items || [],
            history: db.action_history || [],
            team: db.comments || [],
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' }),
          supabase.from('app_state').upsert({
            id: 5,
            projects: db.notifications || [],
            team: db.audit_logs || [],
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' })
        ]);
        return true;
      }
    }
  } catch (err) {
    console.warn('Could not save tracker db to Supabase app_state:', err);
  }
  return false;
}

async function loadTrackerDb() {
  if (trackerDbInMemory) {
    return trackerDbInMemory;
  }
  if (loadTrackerDbPromise) {
    return loadTrackerDbPromise;
  }

  loadTrackerDbPromise = (async () => {
    const supabaseDb = await loadTrackerDbFromSupabase();
    if (supabaseDb) {
      trackerDbInMemory = supabaseDb;
      return trackerDbInMemory;
    }

    try {
      if (fs.existsSync(TRACKER_DB_PATH)) {
        const content = fs.readFileSync(TRACKER_DB_PATH, 'utf8');
        trackerDbInMemory = JSON.parse(content);
        return trackerDbInMemory;
      }
    } catch (e) {
      console.warn('Failed to read tracker db from disk:', e);
    }

    trackerDbInMemory = JSON.parse(JSON.stringify(INITIAL_TRACKER_DB));
    return trackerDbInMemory;
  })();

  try {
    return await loadTrackerDbPromise;
  } finally {
    loadTrackerDbPromise = null;
  }
}

// Background sequential & coalesced saving to prevent race conditions and write-write locks in Supabase.
function triggerTrackerDbSave() {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
  }

  saveTimeout = setTimeout(() => {
    saveTimeout = null;
    const dataToSave = JSON.parse(JSON.stringify(trackerDbInMemory));

    saveQueuePromise = saveQueuePromise.then(async () => {
      const savedToSupabase = await saveTrackerDbToSupabase(dataToSave);
      if (!savedToSupabase) {
        try {
          fs.writeFileSync(TRACKER_DB_PATH, JSON.stringify(dataToSave, null, 2), 'utf8');
        } catch (e) {
          console.warn('Cannot write tracker db to disk (read-only filesystem), saved in-memory instead:', e);
        }
      }
    }).catch(err => {
      console.error('Error saving tracker db in background queue:', err);
    });
  }, 50); // 50ms coalescing window
}

async function saveTrackerDb(data: any) {
  trackerDbInMemory = data;
  triggerTrackerDbSave();
}

// Helper functions to manage unified RTP state
const defaultStatuses = [
  { id: 'not_started', label: 'Not Started', color: '#64748B' },
  { id: 'in_progress', label: 'In Progress', color: '#06B6D4' },
  { id: 'on_hold', label: 'On Hold', color: '#F59E0B' },
  { id: 'completed', label: 'Completed', color: '#10B981' },
  { id: 'blocked', label: 'Blocked', color: '#EF4444' }
];

let rtpAppStateInMemory: any = null;
let loadRtpAppStatePromise: Promise<any> | null = null;

async function getRtpAppState(): Promise<{ team: any[], projects: any[], matrix: any[], statuses: any[], history?: any[] }> {
  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (url && key) {
      const supabase = getSupabase();
      if (supabase) {
        const { data, error } = await supabase
          .from('app_state')
          .select('*')
          .eq('id', 1)
          .maybeSingle();
        if (!error && data) {
          rtpAppStateInMemory = {
            team: Array.isArray(data.team) ? data.team : [],
            projects: Array.isArray(data.projects) ? data.projects : [],
            matrix: Array.isArray(data.matrix) ? data.matrix : [],
            history: Array.isArray(data.history) ? data.history : [],
            statuses: defaultStatuses
          };
          return rtpAppStateInMemory;
        }
      }
    }
  } catch (err) {
    console.warn('Could not fetch RTP state from Supabase:', err);
  }

  if (rtpAppStateInMemory) {
    return rtpAppStateInMemory;
  }

  // Fallback to local db.json
  try {
    const dbPath = getWritablePath('db.json');
    if (fs.existsSync(dbPath)) {
      const content = fs.readFileSync(dbPath, 'utf8');
      const db = JSON.parse(content);
      rtpAppStateInMemory = {
        team: Array.isArray(db.team) ? db.team : [],
        projects: Array.isArray(db.projects) ? db.projects : [],
        matrix: Array.isArray(db.matrix) ? db.matrix : [],
        history: Array.isArray(db.history) ? db.history : [],
        statuses: Array.isArray(db.statuses) ? db.statuses : defaultStatuses
      };
      return rtpAppStateInMemory;
    }
  } catch (err) {
    console.warn('Could not read db.json:', err);
  }

  rtpAppStateInMemory = { team: [], projects: [], matrix: [], history: [], statuses: defaultStatuses };
  return rtpAppStateInMemory;
}

async function saveRtpAppState(state: { team: any[], projects: any[], matrix: any[], statuses?: any[], history?: any[] }) {
  rtpAppStateInMemory = {
    team: state.team || [],
    projects: state.projects || [],
    matrix: state.matrix || [],
    history: state.history || (rtpAppStateInMemory ? rtpAppStateInMemory.history : []),
    statuses: state.statuses || (rtpAppStateInMemory ? rtpAppStateInMemory.statuses : defaultStatuses)
  };

  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (url && key) {
      const supabase = getSupabase();
      if (supabase) {
        // Only include columns that exist in the Supabase app_state table schema: id, team, projects, matrix, history, updated_at
        const dbPayload = {
          id: 1,
          team: state.team || [],
          projects: state.projects || [],
          matrix: state.matrix || [],
          history: state.history || (rtpAppStateInMemory ? rtpAppStateInMemory.history : []),
          updated_at: new Date().toISOString()
        };
        const { error } = await supabase
          .from('app_state')
          .upsert(dbPayload, { onConflict: 'id' });
        if (error) {
          console.error('Could not save RTP state to Supabase:', error.message || error);
        } else {
          return true;
        }
      }
    }
  } catch (err) {
    console.warn('Could not save RTP state to Supabase:', err);
  }

  // Fallback to local db.json
  try {
    const dbPath = getWritablePath('db.json');
    fs.writeFileSync(dbPath, JSON.stringify(state, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.warn('Could not write db.json:', err);
  }
  return false;
}

// Helper functions to get Project Roster context from Supabase or Fallback
async function getProjectsFromAppState(): Promise<any[]> {
  const state = await getRtpAppState();
  return state.projects;
}

async function getTeamFromAppState(): Promise<any[]> {
  const state = await getRtpAppState();
  return state.team;
}

let lastRosterSyncTime = 0;
async function syncRosterToDb() {
  // Dynamic roster integration is fully integrated via queryDb. This is a no-op fallback.
}

// Global double-engine query manager (internal synchronous executor)
async function queryDbInternal(tableName: string, operation: 'select' | 'insert' | 'update' | 'delete', args: any = {}): Promise<{ data?: any, success?: boolean, isSupabase: boolean }> {
  const isSupabaseActive = await checkSupabaseActive();

  // 1. Intercept Statuses (completely dynamic)
  if (tableName === 'gappify_statuses') {
    const state = await getRtpAppState();
    const currentStatuses = state.statuses || defaultStatuses;

    if (operation === 'select') {
      let data = currentStatuses;
      if (args.eq && args.eq.id) {
        data = data.filter((s: any) => s.id === args.eq.id);
      }
      return { data, isSupabase: isSupabaseActive };
    }

    if (operation === 'insert' || operation === 'update') {
      const { id, label, color } = args.values;
      const existingIndex = currentStatuses.findIndex((s: any) => s.id === id);
      const updatedStatus = { id, label, color };

      if (existingIndex !== -1) {
        currentStatuses[existingIndex] = { ...currentStatuses[existingIndex], ...updatedStatus };
      } else {
        currentStatuses.push(updatedStatus);
      }
      state.statuses = currentStatuses;
      await saveRtpAppState(state);
      return { data: updatedStatus, isSupabase: isSupabaseActive };
    }

    if (operation === 'delete' && args.eq && args.eq.id) {
      state.statuses = currentStatuses.filter((s: any) => s.id !== args.eq.id);
      await saveRtpAppState(state);
      return { success: true, isSupabase: isSupabaseActive };
    }

    return { success: true, isSupabase: isSupabaseActive };
  }

  // 2. Intercept Customers / Tenants (derived from Project Roster)
  if (tableName === 'gappify_customers') {
    if (operation === 'select') {
      const projects = await getProjectsFromAppState();
      const mappedCustomers = projects.map((p: any) => ({
        id: p.id,
        name: p.name,
        domain: p.domains || (p.name || '').toLowerCase().replace(/[^a-z0-9]/g, '') + '.com',
        created_at: p.projectStartDate || p.stageStartDate || new Date().toISOString()
      }));
      let data = mappedCustomers;
      if (args.eq && args.eq.id) {
        data = data.filter((c: any) => c.id === args.eq.id);
      }
      return { data, isSupabase: isSupabaseActive };
    }

    if (operation === 'insert' || operation === 'update') {
      const { id, name, domain, domains } = args.values;
      const state = await getRtpAppState();
      let existingIndex = state.projects.findIndex((p: any) => p.id === id);

      const updatedProject = {
        id: id || (existingIndex !== -1 ? state.projects[existingIndex].id : 'p' + Math.random().toString(36).substr(2, 9)),
        name: name || (existingIndex !== -1 ? state.projects[existingIndex].name : ''),
        pmId: existingIndex !== -1 ? state.projects[existingIndex].pmId : 'u3',
        faId: existingIndex !== -1 ? state.projects[existingIndex].faId : 'u1',
        clientSize: existingIndex !== -1 ? state.projects[existingIndex].clientSize : 'Mid-Market',
        stage: existingIndex !== -1 ? state.projects[existingIndex].stage : 'Initial',
        stageStartDate: existingIndex !== -1 ? state.projects[existingIndex].stageStartDate : new Date().toISOString(),
        integrationType: existingIndex !== -1 ? state.projects[existingIndex].integrationType : 'Mixed Integration',
        domains: domains || domain || (existingIndex !== -1 ? state.projects[existingIndex].domains : undefined)
      };

      if (existingIndex !== -1) {
        state.projects[existingIndex] = { ...state.projects[existingIndex], ...updatedProject };
      } else {
        state.projects.push(updatedProject);
      }

      await saveRtpAppState(state);
      return { data: updatedProject, isSupabase: isSupabaseActive };
    }

    if (operation === 'delete' && args.eq && args.eq.id) {
      const state = await getRtpAppState();
      state.projects = state.projects.filter((p: any) => p.id !== args.eq.id);
      await saveRtpAppState(state);
      return { success: true, isSupabase: isSupabaseActive };
    }

    return { success: true, isSupabase: isSupabaseActive };
  }

  // 3. Intercept Users (derived from Team Roster)
  if (tableName === 'gappify_users') {
    const getMappedUsers = async () => {
      const rosterTeam = await getTeamFromAppState();
      const mapped = rosterTeam.map((member: any) => {
        let role = 'gappify_member';
        if (member.roles && member.roles.includes('customer')) {
          role = member.adminRole === 'System Manager' ? 'customer_admin' : 'customer_user';
        } else if (member.roles && (member.roles.includes('PM') || member.roles.includes('FA'))) {
          role = member.adminRole === 'System Manager' ? 'gappify_admin' : 'gappify_member';
        } else {
          role = member.adminRole === 'System Manager' ? 'gappify_admin' : 'gappify_member';
        }

        let email = member.email || '';
        if (!email && member.name) {
          const cleanName = member.name.toLowerCase().replace(/[^a-z0-9]/g, '');
          const domain = (member.roles && member.roles.includes('customer')) ? 'customer.com' : 'gappify.com';
          email = `${cleanName}@${domain}`;
        }

        return {
          id: member.id,
          email: email.trim().toLowerCase(),
          name: member.name,
          role: role,
          customer_id: (member.accessibleProjects && member.accessibleProjects[0]) || null,
          accessibleProjects: member.accessibleProjects || []
        };
      });

      if (!mapped.some(u => u.email === 'damian@gappify.com')) {
        mapped.push({
          id: 'damian-super',
          email: 'damian@gappify.com',
          name: 'Damian Ortiz',
          role: 'gappify_admin',
          customer_id: null,
          accessibleProjects: []
        });
      }

      return mapped;
    };

    if (operation === 'select') {
      const users = await getMappedUsers();
      let data = users;
      if (args.eq) {
        if (args.eq.email) {
          const cleanEmail = String(args.eq.email).trim().toLowerCase();
          data = data.filter((u: any) => u.email === cleanEmail);
        }
        if (args.eq.id) {
          data = data.filter((u: any) => u.id === args.eq.id);
        }
      }
      return { data, isSupabase: isSupabaseActive };
    }

    if (operation === 'insert' || operation === 'update') {
      const { id, email, name, role, customer_id } = args.values;
      const state = await getRtpAppState();
      const cleanEmail = String(email || '').trim().toLowerCase();

      let roles: string[] = ['PM'];
      let adminRole = 'System User';
      if (role === 'gappify_admin') {
        roles = ['PM', 'FA'];
        adminRole = 'System Manager';
      } else if (role === 'gappify_member') {
        roles = ['PM'];
        adminRole = 'System User';
      } else if (role === 'customer_admin' || role === 'customer_user') {
        roles = ['customer'];
        adminRole = role === 'customer_admin' ? 'System Manager' : 'System User';
      }

      const accessibleProjects = customer_id ? [customer_id] : [];

      let existingIndex = state.team.findIndex((t: any) => (t.email || '').trim().toLowerCase() === cleanEmail);
      if (existingIndex === -1 && id) {
        existingIndex = state.team.findIndex((t: any) => t.id === id);
      }

      const updatedMember = {
        id: id || (existingIndex !== -1 ? state.team[existingIndex].id : 'u' + Math.random().toString(36).substr(2, 9)),
        name: name || (existingIndex !== -1 ? state.team[existingIndex].name : ''),
        email: cleanEmail,
        roles: roles,
        adminRole: adminRole,
        isActive: true,
        accessibleProjects: accessibleProjects
      };

      if (existingIndex !== -1) {
        state.team[existingIndex] = { ...state.team[existingIndex], ...updatedMember };
      } else {
        state.team.push(updatedMember);
      }

      await saveRtpAppState(state);
      return { data: { id: updatedMember.id, email: cleanEmail, name: updatedMember.name, role, customer_id }, isSupabase: isSupabaseActive };
    }

    if (operation === 'delete' && args.eq) {
      const state = await getRtpAppState();
      if (args.eq.email) {
        const cleanEmail = String(args.eq.email).trim().toLowerCase();
        state.team = state.team.filter((t: any) => (t.email || '').trim().toLowerCase() !== cleanEmail);
      } else if (args.eq.id) {
        state.team = state.team.filter((t: any) => t.id !== args.eq.id);
      }
      await saveRtpAppState(state);
      return { success: true, isSupabase: isSupabaseActive };
    }

    return { success: true, isSupabase: isSupabaseActive };
  }

  // --- Unified Firestore-like DB Execution via app_state / local fallback ---
  const db = await loadTrackerDb();
  let localKey: string = tableName;
  if (tableName === 'gappify_statuses') localKey = 'statuses';
  else if (tableName === 'gappify_customers') localKey = 'customers';
  else if (tableName === 'gappify_users') localKey = 'users';
  else if (tableName === 'gappify_action_items') localKey = 'action_items';
  else if (tableName === 'gappify_action_history') localKey = 'action_history';
  else if (tableName === 'gappify_comments') localKey = 'comments';
  else if (tableName === 'gappify_audit_logs') localKey = 'audit_logs';
  else if (tableName === 'gappify_notifications') localKey = 'notifications';

  if (!db[localKey]) {
    db[localKey] = [];
  }

  if (operation === 'select') {
    let list = [...db[localKey]];
    if (args.eq) {
      list = list.filter((row: any) => {
        return Object.entries(args.eq).every(([key, val]) => {
          return String(row[key]) === String(val);
        });
      });
    }
    if (args.order) {
      const col = args.order.column;
      const asc = args.order.ascending ?? true;
      list.sort((a, b) => {
        const valA = String(a[col] || '');
        const valB = String(b[col] || '');
        return asc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      });
    }
    return { data: list, isSupabase: isSupabaseActive };
  } else if (operation === 'insert') {
    const newRecord = { ...args.values };
    db[localKey].push(newRecord);
    await saveTrackerDb(db);
    return { data: newRecord, isSupabase: isSupabaseActive };
  } else if (operation === 'update') {
    let updated = null;
    db[localKey] = db[localKey].map((row: any) => {
      const matches = args.eq ? Object.entries(args.eq).every(([key, val]) => String(row[key]) === String(val)) : false;
      if (matches) {
        updated = { ...row, ...args.values };
        return updated;
      }
      return row;
    });
    await saveTrackerDb(db);
    return { data: updated || args.values, isSupabase: isSupabaseActive };
  } else if (operation === 'delete') {
    db[localKey] = db[localKey].filter((row: any) => {
      const matches = args.eq ? Object.entries(args.eq).every(([key, val]) => String(row[key]) === String(val)) : false;
      return !matches;
    });
    await saveTrackerDb(db);
    return { success: true, isSupabase: isSupabaseActive };
  }

  return { success: false, isSupabase: isSupabaseActive };
}

// Global FIFO queue to sequence all database read/write queries to prevent race conditions and concurrent write conflicts.
let queryQueuePromise: Promise<any> = Promise.resolve();

async function queryDb(tableName: string, operation: 'select' | 'insert' | 'update' | 'delete', args: any = {}): Promise<{ data?: any, success?: boolean, isSupabase: boolean }> {
  return new Promise((resolve, reject) => {
    queryQueuePromise = queryQueuePromise.then(async () => {
      try {
        const result = await queryDbInternal(tableName, operation, args);
        resolve(result);
      } catch (err) {
        reject(err);
      }
    }).catch(err => {
      console.error('Database query queue execution error:', err);
    });
  });
}

// Authentication & Tenant Role-Resolver Middleware
async function gappifyAuthMiddleware(req: any, res: any, next: any) {
  try {
    const authHeader = req.headers.authorization;
    let email = req.headers['x-user-email'] || '';
    let name = req.headers['x-user-name'] || '';

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const supabase = getSupabase();
        if (supabase) {
          const { data: { user }, error } = await supabase.auth.getUser(token);
          if (!error && user) {
            email = user.email || email;
            name = user.user_metadata?.full_name || user.user_metadata?.name || name || email.split('@')[0];
          }
        }
      } catch (e) {
        // Fallback
      }
    }

    if (!email) {
      return res.status(401).json({ error: 'Unauthorized', message: 'No authenticated user context provided.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const domain = cleanEmail.split('@')[1] || '';

    // Load dynamic users from the team roster of the app state
    const usersResult = await queryDb('gappify_users', 'select');
    const registeredUsers = usersResult.data || [];

    // Find the current user in mapped roster team members
    const rosterUser = registeredUsers.find((u: any) => u.email === cleanEmail);

    let role = 'customer_user';
    let customerId: string | null = null;
    let accessibleProjects: string[] = [];

    if (rosterUser) {
      role = rosterUser.role;
      customerId = rosterUser.customer_id;
      accessibleProjects = rosterUser.accessibleProjects || [];
      if (customerId && accessibleProjects.length === 0) {
        accessibleProjects = [customerId];
      }
    } else if (cleanEmail === 'damian@gappify.com') {
      role = 'gappify_admin';
      customerId = null;
    } else if (domain === 'gappify.com') {
      role = 'gappify_member';
      customerId = null;
    } else {
      // Find project where user might match by domain
      const customersResult = await queryDb('gappify_customers', 'select');
      const customers = customersResult.data || [];
      const matchingCustomer = customers.find((c: any) => {
        const allowedDomains = (c.domain || '').split(',').map((d: any) => d.trim().toLowerCase());
        return allowedDomains.includes(domain);
      });
      if (matchingCustomer) {
        role = 'customer_user';
        customerId = matchingCustomer.id;
        accessibleProjects = [customerId];
      } else {
        // Unknown domain fallback for testing
        role = 'customer_user';
        customerId = customers[0]?.id || 'p1'; 
        accessibleProjects = [customerId];
      }
    }

    req.user = {
      email: cleanEmail,
      name: name || (rosterUser ? rosterUser.name : cleanEmail.split('@')[0]),
      role,
      customerId,
      accessibleProjects
    };
    next();
  } catch (error: any) {
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
}

// Role and Scope Boundary Enforcer
function enforceAccessControl(user: any, actionItem: any, actionType: 'read' | 'create' | 'update' | 'delete' | 'comment') {
  if (user.role === 'gappify_admin') return; // Master Admin bypass
  
  if (user.role === 'gappify_member') {
    if (actionType === 'delete') {
      throw new Error('403 Forbidden: Only system administrators can delete task records.');
    }
    return; // Member can read/create/edit all tenants
  }

  // Tenant bound checks
  const isAccessible = user.accessibleProjects && user.accessibleProjects.includes(actionItem.customer_id);
  const isDirectMatch = user.customerId && actionItem.customer_id === user.customerId;

  if (!isAccessible && !isDirectMatch) {
    throw new Error('403 Forbidden: Cross-tenant data boundary restriction. You are not authorized to view or edit this resource.');
  }

  if (actionType === 'delete') {
    throw new Error('403 Forbidden: Only Gappify administrators can delete task records.');
  }

  if (user.role === 'customer_user') {
    if (actionType === 'create' || actionType === 'update') {
      throw new Error('403 Forbidden: customer_user role has read-only access with commenting privileges.');
    }
  }
}

// Captured list of fields for the State Audit history logger
const AUDITABLE_FIELDS = [
  { payloadKey: 'title', dbKey: 'title' },
  { payloadKey: 'description', dbKey: 'description' },
  { payloadKey: 'status', dbKey: 'status' },
  { payloadKey: 'priority', dbKey: 'priority' },
  { payloadKey: 'ownerName', dbKey: 'owner_name' },
  { payloadKey: 'owner_name', dbKey: 'owner_name' },
  { payloadKey: 'ownerEmail', dbKey: 'owner_email' },
  { payloadKey: 'owner_email', dbKey: 'owner_email' },
  { payloadKey: 'deadline', dbKey: 'deadline' },
  { payloadKey: 'jiraLink', dbKey: 'jira_link' },
  { payloadKey: 'jira_link', dbKey: 'jira_link' }
];

// Side-effects logger & notification dispatcher
async function logStateChangesAndNotify(
  actionId: string,
  oldItem: any,
  newItem: any,
  user: any
) {
  try {
    const changes: any[] = [];
    const finalItem = { ...oldItem, ...newItem };

    // 1. Compare fields and log histories
    if (oldItem) {
      for (const field of AUDITABLE_FIELDS) {
        const hasNewVal = newItem[field.payloadKey] !== undefined;
        if (hasNewVal) {
          const oldVal = oldItem[field.dbKey];
          const newVal = newItem[field.payloadKey];
          if (String(oldVal || '') !== String(newVal || '')) {
            const histId = 'hist-' + Math.random().toString(36).substr(2, 9);
            const historyEntry = {
              id: histId,
              action_id: actionId,
              changed_by: user.name,
              changed_by_email: user.email,
              field: field.dbKey,
              old_value: oldVal === null || oldVal === undefined ? '' : String(oldVal),
              new_value: newVal === null || newVal === undefined ? '' : String(newVal),
              timestamp: new Date().toISOString()
            };
            await queryDb('gappify_action_history', 'insert', { values: historyEntry });
            changes.push(`${field.dbKey}: "${oldVal}" ➔ "${newVal}"`);
          }
        }
      }
    }

    // 2. Dispatch simulated Google Suite Email & Chat alerts
    const finalTitle = finalItem.title || 'Untitled Task';
    const finalOwnerEmail = finalItem.owner_email || finalItem.ownerEmail || 'unassigned@gappify.com';
    const finalOwnerName = finalItem.owner_name || finalItem.ownerName || 'Unassigned';
    const finalStatus = finalItem.status || 'not_started';
    const finalDeadline = finalItem.deadline || 'N/A';
    const finalJiraLink = finalItem.jira_link || finalItem.jiraLink || 'None';

    const actionText = oldItem ? `updated (Changes: ${changes.join(', ') || 'No primary fields changed'})` : 'created';

    // Fetch project-specific Gappify team members (PM & FA) for targeted notifications
    let pmEmail = 'pm@gappify.com';
    let pmName = 'Project Manager';
    let faEmail = 'fa@gappify.com';
    let faName = 'Functional Analyst';
    let matchedProjectName = finalItem.customer_id;

    try {
      const projectsList = await getProjectsFromAppState();
      const teamList = await getTeamFromAppState();

      const matchedProj = projectsList.find((p: any) => p.id === finalItem.customer_id);
      if (matchedProj) {
        matchedProjectName = matchedProj.name || matchedProjectName;
        const pmMember = teamList.find((t: any) => t.id === matchedProj.pmId);
        if (pmMember) {
          pmEmail = pmMember.email || pmEmail;
          pmName = pmMember.name || pmName;
        }
        const faMember = teamList.find((t: any) => t.id === matchedProj.faId);
        if (faMember) {
          faEmail = faMember.email || faEmail;
          faName = faMember.name || faName;
        }
      }
    } catch (teamErr) {
      console.warn('Could not resolve project team details for notifications:', teamErr);
    }

    // Email alert simulate for Owner
    const emailNotifId = 'notif-email-' + Math.random().toString(36).substr(2, 9);
    await queryDb('gappify_notifications', 'insert', {
      values: {
        id: emailNotifId,
        action_id: actionId,
        type: 'email',
        recipient: finalOwnerEmail,
        title: `📧 [Gappify Implementation Alert] Task "${finalTitle}" ${oldItem ? 'Modified' : 'Assigned'}`,
        message: `Hello ${finalOwnerName},\n\nA task under your tenant assignment has been ${actionText} by ${user.name} (${user.email}).\n\n📝 Title: ${finalTitle}\n📅 Deadline: ${finalDeadline}\n📈 Status: ${finalStatus}\n🔗 Jira Key: ${finalJiraLink}\n\nThis is a secure system dispatch from the ERP Onboarding Implementation Tracker.`,
        status: 'sent',
        timestamp: new Date().toISOString()
      }
    });

    // Targeted PM notification
    const pmNotifId = 'notif-email-pm-' + Math.random().toString(36).substr(2, 9);
    await queryDb('gappify_notifications', 'insert', {
      values: {
        id: pmNotifId,
        action_id: actionId,
        type: 'email',
        recipient: pmEmail,
        title: `📧 [Project Manager Alert] Task "${finalTitle}" ${oldItem ? 'Modified' : 'Assigned'} - Project: ${matchedProjectName}`,
        message: `Hello ${pmName} (Project Manager),\n\nAs the assigned Project Manager for "${matchedProjectName}", you are being notified that task "${finalTitle}" has been ${actionText} by ${user.name} (${user.email}).\n\n📝 Title: ${finalTitle}\n👤 Owner: ${finalOwnerName} (<${finalOwnerEmail}>)\n📅 Deadline: ${finalDeadline}\n📈 Status: ${finalStatus}\n🔗 Jira Key: ${finalJiraLink}\n\nThis is a team-addressed alert from the ERP Onboarding Implementation Tracker.`,
        status: 'sent',
        timestamp: new Date().toISOString()
      }
    });

    // Targeted FA notification
    const faNotifId = 'notif-email-fa-' + Math.random().toString(36).substr(2, 9);
    await queryDb('gappify_notifications', 'insert', {
      values: {
        id: faNotifId,
        action_id: actionId,
        type: 'email',
        recipient: faEmail,
        title: `📧 [Functional Analyst Alert] Task "${finalTitle}" ${oldItem ? 'Modified' : 'Assigned'} - Project: ${matchedProjectName}`,
        message: `Hello ${faName} (Functional Analyst),\n\nAs the assigned Functional Analyst for "${matchedProjectName}", you are being notified that task "${finalTitle}" has been ${actionText} by ${user.name} (${user.email}).\n\n📝 Title: ${finalTitle}\n👤 Owner: ${finalOwnerName} (<${finalOwnerEmail}>)\n📅 Deadline: ${finalDeadline}\n📈 Status: ${finalStatus}\n🔗 Jira Key: ${finalJiraLink}\n\nThis is a team-addressed alert from the ERP Onboarding Implementation Tracker.`,
        status: 'sent',
        timestamp: new Date().toISOString()
      }
    });

    // Google Chat simulated card payload webhook alert
    const chatNotifId = 'notif-gchat-' + Math.random().toString(36).substr(2, 9);
    await queryDb('gappify_notifications', 'insert', {
      values: {
        id: chatNotifId,
        action_id: actionId,
        type: 'gchat',
        recipient: 'Simulated Workspace Alert Webhook Space',
        title: '💬 Google Chat Notification Webhook Space',
        message: `🔔 *Task ${oldItem ? 'Updated' : 'Created'}:* \`[${actionId}]\` *${finalTitle}*\n👤 *Owner:* ${finalOwnerName} (<${finalOwnerEmail}>)\n📅 *Deadline:* ${finalDeadline}\n📈 *Status:* ${finalStatus}\n👤 *Triggered By:* ${user.name} (${user.role})\n💬 *Detail:* ${oldItem ? 'Changed ' + (changes.join(' | ') || 'generic status') : 'Newly registered onboarding step'}\n🔗 *Jira Reference:* ${finalJiraLink}`,
        status: 'sent',
        timestamp: new Date().toISOString()
      }
    });

    // Log admin audit trail for high-level actions
    if (user.role === 'gappify_admin') {
      const auditLogId = 'audit-' + Math.random().toString(36).substr(2, 9);
      await queryDb('gappify_audit_logs', 'insert', {
        values: {
          id: auditLogId,
          user_email: user.email,
          action_type: oldItem ? 'UPDATE_ACTION_ITEM' : 'CREATE_ACTION_ITEM',
          details: `Admin ${user.name} ${oldItem ? 'modified' : 'created'} action task ${actionId} with updates: ${JSON.stringify(newItem)}`,
          timestamp: new Date().toISOString()
        }
      });
    }
  } catch (err: any) {
    console.error('Error logging state changes or notifying:', err.message);
  }
}

// --- TRACKER ENDPOINTS ---

// Admin Database Reset/Bootstrap API
app.post('/api/gappify/bootstrap', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    if (req.user.role !== 'gappify_admin') {
      return res.status(403).json({ error: 'Forbidden', message: 'Bootstrap control is restricted to Gappify Administrators.' });
    }

    // Overwrite with initial clean seed data
    await saveTrackerDb(INITIAL_TRACKER_DB);

    const auditLogId = 'audit-' + Math.random().toString(36).substr(2, 9);
    await queryDb('gappify_audit_logs', 'insert', {
      values: {
        id: auditLogId,
        user_email: req.user.email,
        action_type: 'DATABASE_BOOTSTRAP',
        details: 'Admin re-initialized and bootstrapped the local implementation database schemas.',
        timestamp: new Date().toISOString()
      }
    });

    res.json({ success: true, message: 'Database state has been successfully reset and bootstrapped to baseline configurations.' });
  } catch (error: any) {
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
});

let cachedSupabaseActive: boolean | null = null;
let lastSupabaseCheckTime = 0;

async function checkSupabaseActive(): Promise<boolean> {
  const now = Date.now();
  if (cachedSupabaseActive !== null && (now - lastSupabaseCheckTime < 30000)) {
    return cachedSupabaseActive;
  }
  try {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) {
      cachedSupabaseActive = false;
      lastSupabaseCheckTime = now;
      return false;
    }
    const supabase = getSupabase();
    if (!supabase) {
      cachedSupabaseActive = false;
      lastSupabaseCheckTime = now;
      return false;
    }
    const { data, error } = await supabase.from('app_state').select('id').limit(1);
    cachedSupabaseActive = !error;
    lastSupabaseCheckTime = now;
    return cachedSupabaseActive;
  } catch (e) {
    cachedSupabaseActive = false;
    lastSupabaseCheckTime = now;
    return false;
  }
}

// GET Current User Profile Detail
app.get('/api/gappify/me', gappifyAuthMiddleware, async (req: any, res) => {
  const isSupabase = await checkSupabaseActive();
  res.json({ user: req.user, isSupabase });
});

// GET Statuses
app.get('/api/gappify/statuses', gappifyAuthMiddleware, async (req: any, res) => {
  const result = await queryDb('gappify_statuses', 'select');
  res.json(result.data || []);
});

// POST Statuses (Admin Only)
app.post('/api/gappify/statuses', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    if (req.user.role !== 'gappify_admin') {
      return res.status(403).json({ error: 'Forbidden', message: 'Master status changes are restricted to Gappify Administrators.' });
    }
    const { id, label, color } = req.body;
    if (!id || !label) {
      return res.status(400).json({ error: 'Bad Request', message: 'Status ID and Label are required.' });
    }

    const selectRes = await queryDb('gappify_statuses', 'select', { eq: { id } });
    let finalRecord;
    if (selectRes.data && selectRes.data.length > 0) {
      const updateRes = await queryDb('gappify_statuses', 'update', { eq: { id }, values: { label, color } });
      finalRecord = updateRes.data;
    } else {
      const insertRes = await queryDb('gappify_statuses', 'insert', { values: { id, label, color } });
      finalRecord = insertRes.data;
    }

    // Write audit trail
    await queryDb('gappify_audit_logs', 'insert', {
      values: {
        id: 'audit-' + Math.random().toString(36).substr(2, 9),
        user_email: req.user.email,
        action_type: 'STATUS_LIST_CONFIG',
        details: `Admin modified master status ${id} to "${label}"`,
        timestamp: new Date().toISOString()
      }
    });

    res.json(finalRecord);
  } catch (error: any) {
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
});

// DELETE Statuses (Admin Only)
app.delete('/api/gappify/statuses/:id', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    if (req.user.role !== 'gappify_admin') {
      return res.status(403).json({ error: 'Forbidden', message: 'Master status deletions are restricted to Gappify Administrators.' });
    }
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ error: 'Bad Request', message: 'Status ID is required.' });
    }

    await queryDb('gappify_statuses', 'delete', { eq: { id } });

    // Write audit trail
    await queryDb('gappify_audit_logs', 'insert', {
      values: {
        id: 'audit-' + Math.random().toString(36).substr(2, 9),
        user_email: req.user.email,
        action_type: 'STATUS_LIST_CONFIG_DELETE',
        details: `Admin deleted master status ${id}`,
        timestamp: new Date().toISOString()
      }
    });

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
});

// GET Customers (Tenants)
app.get('/api/gappify/customers', gappifyAuthMiddleware, async (req: any, res) => {
  const result = await queryDb('gappify_customers', 'select');
  const customers = result.data || [];

  if (req.user.role === 'gappify_admin' || req.user.role === 'gappify_member') {
    res.json(customers);
  } else {
    // Restricted to user's assigned projects/customerId
    const restricted = customers.filter((c: any) => {
      const isAccessible = req.user.accessibleProjects && req.user.accessibleProjects.includes(c.id);
      const isDirectMatch = req.user.customerId && c.id === req.user.customerId;
      return isAccessible || isDirectMatch;
    });
    res.json(restricted);
  }
});

// POST Customers (Admin Only)
app.post('/api/gappify/customers', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    if (req.user.role !== 'gappify_admin') {
      return res.status(403).json({ error: 'Forbidden', message: 'Customer Tenant registration is restricted to Gappify Administrators.' });
    }
    const { id, name, domain } = req.body;
    if (!id || !name) {
      return res.status(400).json({ error: 'Bad Request', message: 'Tenant ID and Name are required fields.' });
    }

    const insertRes = await queryDb('gappify_customers', 'insert', { values: { id, name, domain } });
    const finalRecord = insertRes.data;

    await queryDb('gappify_audit_logs', 'insert', {
      values: {
        id: 'audit-' + Math.random().toString(36).substr(2, 9),
        user_email: req.user.email,
        action_type: 'CREATE_TENANT',
        details: `Admin registered/updated customer tenant ${name} (${domain || ''})`,
        timestamp: new Date().toISOString()
      }
    });

    res.json(finalRecord);
  } catch (error: any) {
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
});

// GET Users directory (Filtered securely by role for dropdown population)
app.get('/api/gappify/users', gappifyAuthMiddleware, async (req: any, res) => {
  const result = await queryDb('gappify_users', 'select');
  const allUsers = result.data || [];
  
  if (req.user.role === 'gappify_admin' || req.user.role === 'gappify_member') {
    res.json(allUsers);
  } else {
    // Customer users can see customer users of their tenant and Gappify team members assigned to their project
    const filtered = allUsers.filter((u: any) => {
      const belongsToTenant = u.customer_id === req.user.customerId || (u.accessibleProjects && u.accessibleProjects.includes(req.user.customerId));
      const isAssignedGappifyStaff = (u.role === 'gappify_admin' || u.role === 'gappify_member') && 
        (u.accessibleProjects && u.accessibleProjects.includes(req.user.customerId));
      return belongsToTenant || isAssignedGappifyStaff;
    });
    res.json(filtered);
  }
});

// POST Users management (Admin Only)
app.post('/api/gappify/users', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    if (req.user.role !== 'gappify_admin') {
      return res.status(403).json({ error: 'Forbidden', message: 'User role & tenant mapping updates are restricted to Gappify Administrators.' });
    }
    const { id, email, name, role, customer_id } = req.body;
    if (!email || !name || !role) {
      return res.status(400).json({ error: 'Bad Request', message: 'User Email, Name, and Role are required fields.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const userId = id || 'user-' + Math.random().toString(36).substr(2, 9);

    const updateRes = await queryDb('gappify_users', 'update', {
      eq: { email: cleanEmail },
      values: { id: userId, email: cleanEmail, name, role, customer_id: customer_id || null }
    });
    const finalRecord = updateRes.data;

    await queryDb('gappify_audit_logs', 'insert', {
      values: {
        id: 'audit-' + Math.random().toString(36).substr(2, 9),
        user_email: req.user.email,
        action_type: 'UPDATE_USER_TENANT',
        details: `Admin modified roles/tenants mapping for user ${cleanEmail} to Role: ${role}, Tenant: ${customer_id || 'Global'}`,
        timestamp: new Date().toISOString()
      }
    });

    res.json(finalRecord);
  } catch (error: any) {
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
});

// GET Action Items
app.get('/api/gappify/actions', gappifyAuthMiddleware, async (req: any, res) => {
  const result = await queryDb('gappify_action_items', 'select', { order: { column: 'id', ascending: true } });
  const allActions = result.data || [];

  if (req.user.role === 'gappify_admin' || req.user.role === 'gappify_member') {
    res.json(allActions);
  } else {
    const filtered = allActions.filter((a: any) => a.customer_id === req.user.customerId);
    res.json(filtered);
  }
});

// POST Action Items
app.post('/api/gappify/actions', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    const { customer_id, title, description, status, priority, owner_name, owner_email, deadline, jira_link } = req.body;
    if (!customer_id || !title || !status || !priority || !owner_name || !owner_email || !deadline) {
      return res.status(400).json({ error: 'Bad Request', message: 'Missing required action item fields.' });
    }

    const testItem = { customer_id };
    enforceAccessControl(req.user, testItem, 'create');

    // Get next implementation index
    const allRes = await queryDb('gappify_action_items', 'select');
    const all = allRes.data || [];
    let nextNum = 105;
    all.forEach((item: any) => {
      const match = String(item.id).match(/^GAP-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1]);
        if (num >= nextNum) {
          nextNum = num + 1;
        }
      }
    });
    const finalId = `GAP-${nextNum}`;

    const newRecord = {
      id: finalId,
      customer_id,
      title,
      description: description || '',
      status,
      priority,
      owner_name,
      owner_email,
      deadline,
      jira_link: jira_link || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const insertRes = await queryDb('gappify_action_items', 'insert', { values: newRecord });
    const saved = insertRes.data || newRecord;

    // Trigger side-effects (Notify assignees)
    await logStateChangesAndNotify(finalId, null, saved, req.user);

    res.status(201).json(saved);
  } catch (error: any) {
    const statusCode = error.message.includes('403') ? 403 : 500;
    res.status(statusCode).json({ error: 'Access Denied', message: error.message });
  }
});

// PATCH Action Item
app.patch('/api/gappify/actions/:id', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    const { id } = req.params;
    const findRes = await queryDb('gappify_action_items', 'select', { eq: { id } });
    if (!findRes.data || findRes.data.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Target Action item does not exist.' });
    }

    const existing = findRes.data[0];
    enforceAccessControl(req.user, existing, 'update');

    // Filter incoming payload keys to avoid rogue properties
    const values: any = { updated_at: new Date().toISOString() };
    const allowedKeys = ['customer_id', 'title', 'description', 'status', 'priority', 'owner_name', 'owner_email', 'deadline', 'jira_link'];
    allowedKeys.forEach(k => {
      if (req.body[k] !== undefined) {
        values[k] = req.body[k];
      }
      // Support camelCase mappings
      const camel = k.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
      if (req.body[camel] !== undefined) {
        values[k] = req.body[camel];
      }
    });

    const updateRes = await queryDb('gappify_action_items', 'update', { eq: { id }, values });
    const saved = updateRes.data || { ...existing, ...values };

    // Capture changes & Dispatch Workspace webhooks
    await logStateChangesAndNotify(id, existing, values, req.user);

    res.json(saved);
  } catch (error: any) {
    const statusCode = error.message.includes('403') ? 403 : 500;
    res.status(statusCode).json({ error: 'Access Denied', message: error.message });
  }
});

// DELETE Action Item (Admin Only)
app.delete('/api/gappify/actions/:id', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    const { id } = req.params;
    const findRes = await queryDb('gappify_action_items', 'select', { eq: { id } });
    if (!findRes.data || findRes.data.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Target Action item does not exist.' });
    }

    const existing = findRes.data[0];
    enforceAccessControl(req.user, existing, 'delete');

    await queryDb('gappify_action_items', 'delete', { eq: { id } });

    // Clean comment logs & history logs
    await queryDb('gappify_comments', 'delete', { eq: { action_id: id } });
    await queryDb('gappify_action_history', 'delete', { eq: { action_id: id } });

    // Write admin audit
    await queryDb('gappify_audit_logs', 'insert', {
      values: {
        id: 'audit-' + Math.random().toString(36).substr(2, 9),
        user_email: req.user.email,
        action_type: 'DELETE_ACTION_ITEM',
        details: `Admin deleted action task ${id} (${existing.title})`,
        timestamp: new Date().toISOString()
      }
    });

    res.json({ success: true, message: `Task ${id} has been successfully deleted.` });
  } catch (error: any) {
    const statusCode = error.message.includes('403') ? 403 : 500;
    res.status(statusCode).json({ error: 'Access Denied', message: error.message });
  }
});

// GET Action History Logs
app.get('/api/gappify/history', gappifyAuthMiddleware, async (req: any, res) => {
  const result = await queryDb('gappify_action_history', 'select', { order: { column: 'timestamp', ascending: false } });
  const logs = result.data || [];

  if (req.user.role === 'gappify_admin' || req.user.role === 'gappify_member') {
    res.json(logs);
  } else {
    // If client tenant, load action items first to filter history by client scope
    const itemsRes = await queryDb('gappify_action_items', 'select');
    const myItemIds = (itemsRes.data || [])
      .filter((a: any) => a.customer_id === req.user.customerId)
      .map((a: any) => a.id);
    
    const filtered = logs.filter((log: any) => myItemIds.includes(log.action_id));
    res.json(filtered);
  }
});

// GET Comments
app.get('/api/gappify/comments', gappifyAuthMiddleware, async (req: any, res) => {
  const { action_id } = req.query;
  if (!action_id) {
    return res.status(400).json({ error: 'Bad Request', message: 'action_id query parameter is required.' });
  }

  // Load target action item to verify tenancy access boundaries
  const itemRes = await queryDb('gappify_action_items', 'select', { eq: { id: action_id } });
  if (!itemRes.data || itemRes.data.length === 0) {
    return res.status(404).json({ error: 'Not Found', message: 'Target task does not exist.' });
  }

  const existing = itemRes.data[0];
  enforceAccessControl(req.user, existing, 'read');

  const comRes = await queryDb('gappify_comments', 'select', { eq: { action_id }, order: { column: 'timestamp', ascending: true } });
  res.json(comRes.data || []);
});

// POST Comment
app.post('/api/gappify/comments', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    const { action_id, content } = req.body;
    if (!action_id || !content) {
      return res.status(400).json({ error: 'Bad Request', message: 'Action ID and Content fields are required.' });
    }

    const itemRes = await queryDb('gappify_action_items', 'select', { eq: { id: action_id } });
    if (!itemRes.data || itemRes.data.length === 0) {
      return res.status(404).json({ error: 'Not Found', message: 'Target task does not exist.' });
    }

    const existing = itemRes.data[0];
    enforceAccessControl(req.user, existing, 'comment');

    const commentId = 'com-' + Math.random().toString(36).substr(2, 9);
    const newComment = {
      id: commentId,
      action_id,
      author_name: req.user.name,
      author_email: req.user.email,
      content,
      timestamp: new Date().toISOString()
    };

    const insertRes = await queryDb('gappify_comments', 'insert', { values: newComment });
    res.status(201).json(insertRes.data || newComment);
  } catch (error: any) {
    const statusCode = error.message.includes('403') ? 403 : 500;
    res.status(statusCode).json({ error: 'Access Denied', message: error.message });
  }
});

// GET Audit Logs (Admin Only)
app.get('/api/gappify/audit-logs', gappifyAuthMiddleware, async (req: any, res) => {
  if (req.user.role !== 'gappify_admin') {
    return res.status(403).json({ error: 'Forbidden', message: 'Audit trails access is restricted to Gappify Administrators.' });
  }
  const result = await queryDb('gappify_audit_logs', 'select', { order: { column: 'timestamp', ascending: false } });
  res.json(result.data || []);
});

// GET Communications Queue
app.get('/api/gappify/notifications', gappifyAuthMiddleware, async (req: any, res) => {
  const result = await queryDb('gappify_notifications', 'select', { order: { column: 'timestamp', ascending: false } });
  const list = result.data || [];

  if (req.user.role === 'gappify_admin' || req.user.role === 'gappify_member') {
    res.json(list);
  } else {
    // Customers can only see notifications that mention their own action items
    const itemsRes = await queryDb('gappify_action_items', 'select');
    const myItemIds = (itemsRes.data || [])
      .filter((a: any) => a.customer_id === req.user.customerId)
      .map((a: any) => a.id);
    
    const filtered = list.filter((n: any) => myItemIds.includes(n.action_id));
    res.json(filtered);
  }
});

// POST Excel Sheet Bulk Import pipeline (Admin Only)
app.post('/api/gappify/bulk-import', gappifyAuthMiddleware, async (req: any, res) => {
  try {
    if (req.user.role !== 'gappify_admin') {
      return res.status(403).json({ error: 'Forbidden', message: 'Bulk import capabilities are restricted to Gappify Administrators.' });
    }

    const rows = req.body; // expected: Array of raw row items
    if (!Array.isArray(rows)) {
      return res.status(400).json({ error: 'Bad Request', message: 'Import body payload must be a JSON array of rows.' });
    }

    const actionsRes = await queryDb('gappify_action_items', 'select');
    const existingActions = actionsRes.data || [];

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    const importedItems: any[] = [];

    for (const rawRow of rows) {
      // Map columns: ID, Customer ID, Title, Status, Priority, Owner, Email, Deadline, Description, Jira Link
      // Support lowercase or space-separated variations
      const id = (rawRow.ID || rawRow.id || '').trim();
      const customerId = (rawRow['Customer ID'] || rawRow.customer_id || rawRow.customerId || 'customer-acme').trim();
      const title = (rawRow.Title || rawRow.title || 'Untitled Bulk Task').trim();
      const status = (rawRow.Status || rawRow.status || 'not_started').trim().toLowerCase().replace(' ', '_');
      const priority = (rawRow.Priority || rawRow.priority || 'Medium').trim();
      const ownerName = (rawRow.Owner || rawRow.owner_name || rawRow.ownerName || 'Unassigned').trim();
      const ownerEmail = (rawRow.Email || rawRow.owner_email || rawRow.ownerEmail || 'unassigned@gappify.com').trim();
      const deadline = (rawRow.Deadline || rawRow.deadline || new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0]).trim();
      const description = (rawRow.Description || rawRow.description || '').trim();
      const jiraLink = (rawRow['Jira Link'] || rawRow.jira_link || rawRow.jiraLink || '').trim();

      if (!title) {
        skippedCount++;
        continue;
      }

      const matchExisting = id ? existingActions.find((a: any) => String(a.id).toUpperCase() === id.toUpperCase()) : null;

      if (matchExisting) {
        // Evaluate for field updates
        const updateValues: any = {};
        const changesList: string[] = [];
        
        const mappings = [
          { key: 'title', val: title },
          { key: 'customer_id', val: customerId },
          { key: 'status', val: status },
          { key: 'priority', val: priority },
          { key: 'owner_name', val: ownerName },
          { key: 'owner_email', val: ownerEmail },
          { key: 'deadline', val: deadline },
          { key: 'description', val: description },
          { key: 'jira_link', val: jiraLink || null }
        ];

        mappings.forEach(m => {
          if (String(matchExisting[m.key] || '') !== String(m.val || '')) {
            updateValues[m.key] = m.val;
            changesList.push(`${m.key}: "${matchExisting[m.key]}" ➔ "${m.val}"`);
          }
        });

        if (changesList.length > 0) {
          updateValues.updated_at = new Date().toISOString();
          await queryDb('gappify_action_items', 'update', { eq: { id: matchExisting.id }, values: updateValues });
          
          // Generate history and dispatcher side-effects
          await logStateChangesAndNotify(matchExisting.id, matchExisting, updateValues, req.user);
          updatedCount++;
        } else {
          skippedCount++;
        }
      } else {
        // Generate new sequential GAP ID
        let nextNum = 105;
        const currentActionsRes = await queryDb('gappify_action_items', 'select');
        const currentActions = currentActionsRes.data || [];
        currentActions.forEach((item: any) => {
          const m = String(item.id).match(/^GAP-(\d+)$/i);
          if (m) {
            const num = parseInt(m[1]);
            if (num >= nextNum) nextNum = num + 1;
          }
        });
        const finalId = `GAP-${nextNum}`;

        const newRecord = {
          id: finalId,
          customer_id: customerId,
          title,
          description,
          status,
          priority,
          owner_name: ownerName,
          owner_email: ownerEmail,
          deadline,
          jira_link: jiraLink || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        await queryDb('gappify_action_items', 'insert', { values: newRecord });
        await logStateChangesAndNotify(finalId, null, newRecord, req.user);
        createdCount++;
      }
    }

    // Register high-level import audit
    const auditId = 'audit-' + Math.random().toString(36).substr(2, 9);
    await queryDb('gappify_audit_logs', 'insert', {
      values: {
        id: auditId,
        user_email: req.user.email,
        action_type: 'EXCEL_SHEET_BULK_IMPORT',
        details: `Admin imported Excel sheet. Created: ${createdCount}, Updated: ${updatedCount}, Unchanged/Skipped: ${skippedCount}`,
        timestamp: new Date().toISOString()
      }
    });

    res.json({
      success: true,
      message: 'Sheet data import finished successfully.',
      metrics: { created: createdCount, updated: updatedCount, skipped: skippedCount }
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Internal Server Error', message: error.message });
  }
});

// ==========================================
// MCP (MODEL CONTEXT PROTOCOL) & AGENT API
// ==========================================

const MCP_TOOLS = [
  {
    name: "list_projects",
    description: "List all customer projects and tenants available in the system.",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "get_actions",
    description: "List action items with optional filtering by customer_id or status.",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: { type: "string", description: "Filter by customer/tenant ID (optional)" },
        status: { type: "string", description: "Filter by status: not_started, in_progress, blocked, completed, on_hold (optional)" }
      }
    }
  },
  {
    name: "create_action",
    description: "Create a new onboarding action item for a customer project.",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: { type: "string", description: "Customer/tenant ID" },
        title: { type: "string", description: "Action title" },
        description: { type: "string", description: "Detailed description" },
        status: { type: "string", description: "Status: not_started, in_progress, blocked, completed, on_hold" },
        priority: { type: "string", description: "Priority: Low, Medium, High, Critical" },
        owner_name: { type: "string", description: "Assignee name" },
        owner_email: { type: "string", description: "Assignee email" },
        deadline: { type: "string", description: "Deadline date YYYY-MM-DD" },
        jira_link: { type: "string", description: "Jira ticket link or key (optional)" }
      },
      required: ["customer_id", "title", "owner_email"]
    }
  },
  {
    name: "update_action",
    description: "Update an existing action item status, priority, title, owner, or deadline.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Action ID e.g. GAP-101" },
        title: { type: "string" },
        description: { type: "string" },
        status: { type: "string" },
        priority: { type: "string" },
        owner_name: { type: "string" },
        owner_email: { type: "string" },
        deadline: { type: "string" },
        jira_link: { type: "string" }
      },
      required: ["id"]
    }
  },
  {
    name: "delete_action",
    description: "Delete an action item by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Action ID e.g. GAP-101" }
      },
      required: ["id"]
    }
  },
  {
    name: "update_project",
    description: "Update project details in the project roster (e.g. stage, risk level, market segment, Jira key, assigned PM/FA, notes/currentSituation, completion status).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Project ID, project name, or Jira key" },
        stage: { type: "string", description: "Project implementation stage e.g. Initial, Discovery, Design, Development, UAT, Go-Live, On Hold, Done, Churned" },
        riskLevel: { type: "string", description: "Risk level: Low, Medium, High, N/A" },
        risk: { type: "string", description: "Alias for riskLevel" },
        clientSize: { type: "string", description: "Market size: Enterprise, Mid-Market" },
        marketSegment: { type: "string", description: "Alias for clientSize" },
        jiraKey: { type: "string", description: "Connected Jira key e.g. PROJ-101" },
        pmId: { type: "string", description: "Assigned PM member ID or name" },
        pmName: { type: "string", description: "Assigned PM member name" },
        faId: { type: "string", description: "Assigned FA member ID or name" },
        faName: { type: "string", description: "Assigned FA member name" },
        integrationType: { type: "string", description: "Integration type: GPFY Integration, Customer Integration, Mixed Integration" },
        currentSituation: { type: "string", description: "Current situation or project notes" },
        notes: { type: "string", description: "Alias for currentSituation" },
        stageStartDate: { type: "string", description: "ISO timestamp for when stage started" },
        projectStartDate: { type: "string", description: "ISO timestamp for project start date" },
        isCompleted: { type: "boolean", description: "Set project completion status" },
        isChurned: { type: "boolean", description: "Set project churn status" },
        isOnHold: { type: "boolean", description: "Set project on-hold status" }
      },
      required: ["id"]
    }
  },
  {
    name: "batch_update_projects",
    description: "Update multiple projects in the project roster at once. Accepts an array of project updates (by id/name/jiraKey) or a criteria-based filter with updates.",
    inputSchema: {
      type: "object",
      properties: {
        projects: {
          type: "array",
          description: "List of project updates to apply. Each item requires 'id' (or 'name' / 'jiraKey') and the fields to change.",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "Project ID, name, or Jira key" },
              stage: { type: "string", description: "Implementation stage" },
              riskLevel: { type: "string", description: "Risk level: Low, Medium, High, N/A" },
              risk: { type: "string", description: "Alias for riskLevel" },
              clientSize: { type: "string", description: "Market size: Enterprise, Mid-Market" },
              marketSegment: { type: "string", description: "Alias for clientSize" },
              jiraKey: { type: "string", description: "Jira ticket key" },
              pmId: { type: "string", description: "Assigned PM ID or name" },
              faId: { type: "string", description: "Assigned FA ID or name" },
              integrationType: { type: "string", description: "Integration type" },
              currentSituation: { type: "string", description: "Current situation notes" },
              notes: { type: "string", description: "Alias for currentSituation" },
              isCompleted: { type: "boolean" },
              isChurned: { type: "boolean" },
              isOnHold: { type: "boolean" }
            },
            required: ["id"]
          }
        },
        filter: {
          type: "object",
          description: "Optional filter to match multiple projects (e.g. { stage: 'Design' } or { clientSize: 'Mid-Market' })"
        },
        updates: {
          type: "object",
          description: "Bulk updates to apply to all projects matching the filter"
        }
      }
    }
  },
  {
    name: "list_users",
    description: "List all registered users and staff in the system.",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "get_audit_logs",
    description: "Retrieve recent system audit logs.",
    inputSchema: { type: "object", properties: {} }
  }
];

app.get('/api/mcp/tools', async (req, res) => {
  res.json({
    protocol: 'model-context-protocol',
    version: '1.0.0',
    server_name: 'gappify-project-tracker-mcp',
    tools: MCP_TOOLS
  });
});

app.get('/api/mcp/keys', async (req, res) => {
  try {
    const kRes = await queryDb('gappify_app_state', 'select', { eq: { id: 4 } });
    const keys = kRes.data?.[0]?.projects || [];
    res.json({ success: true, keys });
  } catch (err: any) {
    res.json({ success: true, keys: [] });
  }
});

app.post('/api/mcp/keys', async (req, res) => {
  try {
    const { name = 'Agent Key' } = req.body || {};
    const randomHex = Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
    const apiKey = `gap_live_${randomHex}`;
    const newKeyRecord = {
      id: 'key_' + Date.now(),
      name,
      apiKey,
      created_at: new Date().toISOString(),
      last_used: 'Never'
    };

    const kRes = await queryDb('gappify_app_state', 'select', { eq: { id: 4 } });
    const existingKeys = kRes.data?.[0]?.projects || [];
    const updatedKeys = [newKeyRecord, ...existingKeys];

    if (kRes.data && kRes.data.length > 0) {
      await queryDb('gappify_app_state', 'update', {
        eq: { id: 4 },
        values: {
          projects: updatedKeys,
          updated_at: new Date().toISOString()
        }
      });
    } else {
      await queryDb('gappify_app_state', 'insert', {
        values: {
          id: 4,
          projects: updatedKeys,
          updated_at: new Date().toISOString()
        }
      });
    }

    res.json({ success: true, key: newKeyRecord });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/mcp/keys', async (req, res) => {
  try {
    const { id } = req.body || {};
    const kRes = await queryDb('gappify_app_state', 'select', { eq: { id: 4 } });
    const existingKeys = kRes.data?.[0]?.projects || [];
    const updatedKeys = existingKeys.filter((k: any) => k.id !== id);

    if (kRes.data && kRes.data.length > 0) {
      await queryDb('gappify_app_state', 'update', {
        eq: { id: 4 },
        values: {
          projects: updatedKeys,
          updated_at: new Date().toISOString()
        }
      });
    }

    res.json({ success: true, deleted_id: id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/mcp/manifest', async (req, res) => {
  const protocol = req.protocol;
  const host = req.get('host');
  const baseUrl = `${protocol}://${host}`;
  res.json({
    mcpServers: {
      "gappify-tracker": {
        transport: "sse",
        url: `${baseUrl}/api/mcp/sse`,
        toolsEndpoint: `${baseUrl}/api/mcp/call`
      }
    },
    claudeDesktopConfig: {
      "mcpServers": {
        "gappify-project-tracker": {
          "command": "npx",
          "args": ["-y", "@modelcontextprotocol/server-everything"],
          "env": {
            "API_BASE_URL": baseUrl
          }
        }
      }
    },
    apiEndpoints: {
      tools: `${baseUrl}/api/mcp/tools`,
      call: `${baseUrl}/api/mcp/call`
    }
  });
});

app.post('/api/mcp/call', async (req, res) => {
  try {
    const { tool, arguments: args = {} } = req.body;
    if (!tool) {
      return res.status(400).json({ error: 'Missing tool name in request body.' });
    }

    let result: any = null;

    switch (tool) {
      case 'list_projects': {
        const projectsList = await getProjectsFromAppState();
        result = projectsList;
        break;
      }
      case 'update_project': {
        const { id, ...rawUpdates } = args;
        if (!id) {
          return res.status(400).json({ error: 'Missing required parameter: id (project ID, name, or Jira key)' });
        }
        const state = await getRtpAppState();
        const projects = state.projects || [];
        const team = state.team || [];
        const query = String(id).trim().toLowerCase();
        const index = projects.findIndex((p: any) => 
          p.id?.toLowerCase() === query || 
          p.name?.toLowerCase() === query || 
          (p.jiraKey && p.jiraKey.toLowerCase() === query)
        );

        if (index === -1) {
          return res.status(404).json({ error: `Project not found with identifier: "${id}". Use list_projects to see valid project IDs and names.` });
        }

        const currentProj = projects[index];
        const updates: any = { ...rawUpdates };

        // Normalize aliases
        if (updates.risk && !updates.riskLevel) updates.riskLevel = updates.risk;
        if (updates.marketSegment && !updates.clientSize) updates.clientSize = updates.marketSegment;
        if (updates.notes && !updates.currentSituation) updates.currentSituation = updates.notes;

        // Resolve PM if name given
        if (updates.pmName) {
          const matchedPm = team.find((t: any) => t.name?.toLowerCase().includes(updates.pmName.toLowerCase()));
          if (matchedPm) updates.pmId = matchedPm.id;
        } else if (updates.pmId && !team.some((t: any) => t.id === updates.pmId)) {
          const matchedPm = team.find((t: any) => t.name?.toLowerCase().includes(updates.pmId.toLowerCase()));
          if (matchedPm) updates.pmId = matchedPm.id;
        }

        // Resolve FA if name given
        if (updates.faName) {
          const matchedFa = team.find((t: any) => t.name?.toLowerCase().includes(updates.faName.toLowerCase()));
          if (matchedFa) updates.faId = matchedFa.id;
        } else if (updates.faId && !team.some((t: any) => t.id === updates.faId)) {
          const matchedFa = team.find((t: any) => t.name?.toLowerCase().includes(updates.faId.toLowerCase()));
          if (matchedFa) updates.faId = matchedFa.id;
        }

        // Handle stage change specifics
        if (updates.stage && updates.stage !== currentProj.stage) {
          if (!updates.stageStartDate) updates.stageStartDate = new Date().toISOString();
          const history = Array.isArray(currentProj.history) ? [...currentProj.history] : [];
          history.push({
            stage: updates.stage,
            startedAt: updates.stageStartDate,
            updatedBy: req.headers['x-user-email'] || 'AI Agent MCP'
          });
          updates.history = history;

          const stageLower = updates.stage.toLowerCase();
          if (stageLower === 'done' || stageLower === 'completed') updates.isCompleted = true;
          if (stageLower === 'churned') updates.isChurned = true;
          if (stageLower === 'on hold') updates.isOnHold = true;
        }

        const updatedProj = { 
          ...currentProj, 
          ...updates, 
          updated_at: new Date().toISOString() 
        };
        projects[index] = updatedProj;

        await saveRtpAppState({ ...state, projects });

        await queryDb('gappify_audit_logs', 'insert', {
          values: {
            id: 'audit_' + Date.now(),
            user_email: req.headers['x-user-email'] || 'agent@gappify.com',
            user_name: req.headers['x-user-name'] || 'AI Agent',
            action: 'UPDATE_PROJECT_VIA_MCP',
            details: `Updated project "${updatedProj.name}" (ID: ${updatedProj.id}) via MCP tool: ${Object.keys(updates).join(', ')}`,
            timestamp: new Date().toISOString()
          }
        });

        result = { success: true, project: updatedProj };
        break;
      }
      case 'batch_update_projects': {
        const { projects: projectUpdates, filter, updates: bulkUpdates } = args;
        const state = await getRtpAppState();
        const projects = [...(state.projects || [])];
        const team = state.team || [];
        const updatedProjectsList: any[] = [];

        // Helper to normalize and apply single project updates
        const applySingleUpdate = (currentProj: any, rawUpdates: any) => {
          const updates: any = { ...rawUpdates };
          delete updates.id;

          if (updates.risk && !updates.riskLevel) updates.riskLevel = updates.risk;
          if (updates.marketSegment && !updates.clientSize) updates.clientSize = updates.marketSegment;
          if (updates.notes && !updates.currentSituation) updates.currentSituation = updates.notes;

          if (updates.pmName) {
            const matchedPm = team.find((t: any) => t.name?.toLowerCase().includes(updates.pmName.toLowerCase()));
            if (matchedPm) updates.pmId = matchedPm.id;
          } else if (updates.pmId && !team.some((t: any) => t.id === updates.pmId)) {
            const matchedPm = team.find((t: any) => t.name?.toLowerCase().includes(updates.pmId.toLowerCase()));
            if (matchedPm) updates.pmId = matchedPm.id;
          }

          if (updates.faName) {
            const matchedFa = team.find((t: any) => t.name?.toLowerCase().includes(updates.faName.toLowerCase()));
            if (matchedFa) updates.faId = matchedFa.id;
          } else if (updates.faId && !team.some((t: any) => t.id === updates.faId)) {
            const matchedFa = team.find((t: any) => t.name?.toLowerCase().includes(updates.faId.toLowerCase()));
            if (matchedFa) updates.faId = matchedFa.id;
          }

          if (updates.stage && updates.stage !== currentProj.stage) {
            if (!updates.stageStartDate) updates.stageStartDate = new Date().toISOString();
            const history = Array.isArray(currentProj.history) ? [...currentProj.history] : [];
            history.push({
              stage: updates.stage,
              startedAt: updates.stageStartDate,
              updatedBy: req.headers['x-user-email'] || 'AI Agent MCP'
            });
            updates.history = history;

            const stageLower = updates.stage.toLowerCase();
            if (stageLower === 'done' || stageLower === 'completed') updates.isCompleted = true;
            if (stageLower === 'churned') updates.isChurned = true;
            if (stageLower === 'on hold') updates.isOnHold = true;
          }

          return { ...currentProj, ...updates, updated_at: new Date().toISOString() };
        };

        if (Array.isArray(projectUpdates) && projectUpdates.length > 0) {
          // Process explicit array of project updates
          projectUpdates.forEach((item: any) => {
            if (!item.id && !item.name) return;
            const query = String(item.id || item.name).trim().toLowerCase();
            const idx = projects.findIndex((p: any) => 
              p.id?.toLowerCase() === query || 
              p.name?.toLowerCase() === query || 
              (p.jiraKey && p.jiraKey.toLowerCase() === query)
            );

            if (idx !== -1) {
              const updated = applySingleUpdate(projects[idx], item);
              projects[idx] = updated;
              updatedProjectsList.push(updated);
            }
          });
        } else if (filter && bulkUpdates && typeof filter === 'object' && typeof bulkUpdates === 'object') {
          // Process filter-based bulk update
          projects.forEach((proj: any, idx: number) => {
            let matches = true;
            for (const [key, val] of Object.entries(filter)) {
              if (proj[key] !== val && proj[key]?.toLowerCase?.() !== String(val).toLowerCase()) {
                matches = false;
                break;
              }
            }
            if (matches) {
              const updated = applySingleUpdate(proj, bulkUpdates);
              projects[idx] = updated;
              updatedProjectsList.push(updated);
            }
          });
        } else {
          return res.status(400).json({ 
            error: 'batch_update_projects requires either an array of "projects" updates or a "filter" with "updates" object.' 
          });
        }

        if (updatedProjectsList.length > 0) {
          await saveRtpAppState({ ...state, projects });

          await queryDb('gappify_audit_logs', 'insert', {
            values: {
              id: 'audit_' + Date.now(),
              user_email: req.headers['x-user-email'] || 'agent@gappify.com',
              user_name: req.headers['x-user-name'] || 'AI Agent',
              action: 'BATCH_UPDATE_PROJECTS_VIA_MCP',
              details: `Batch updated ${updatedProjectsList.length} project(s) via MCP: ${updatedProjectsList.map(p => p.name || p.id).join(', ')}`,
              timestamp: new Date().toISOString()
            }
          });
        }

        result = { 
          success: true, 
          updated_count: updatedProjectsList.length, 
          projects: updatedProjectsList 
        };
        break;
      }
      case 'get_actions': {
        const aRes = await queryDb('gappify_action_items', 'select');
        let actions = aRes.data || [];
        if (args.customer_id) {
          actions = actions.filter((a: any) => a.customer_id === args.customer_id);
        }
        if (args.status) {
          actions = actions.filter((a: any) => a.status === args.status);
        }
        result = actions;
        break;
      }
      case 'create_action': {
        const { customer_id, title, description = '', status = 'not_started', priority = 'Medium', owner_name = 'Agent User', owner_email, deadline = new Date().toISOString().split('T')[0], jira_link = null } = args;
        if (!customer_id || !title || !owner_email) {
          return res.status(400).json({ error: 'Missing required parameters: customer_id, title, owner_email' });
        }

        let nextNum = 105;
        const currentRes = await queryDb('gappify_action_items', 'select');
        const currentActions = currentRes.data || [];
        currentActions.forEach((item: any) => {
          const m = String(item.id).match(/^GAP-(\d+)$/i);
          if (m) {
            const num = parseInt(m[1]);
            if (num >= nextNum) nextNum = num + 1;
          }
        });
        const finalId = `GAP-${nextNum}`;

        const newRecord = {
          id: finalId,
          customer_id,
          title,
          description,
          status,
          priority,
          owner_name,
          owner_email,
          deadline,
          jira_link,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        await queryDb('gappify_action_items', 'insert', { values: newRecord });
        
        const mockReqUser = { email: owner_email, name: owner_name, role: 'gappify_admin' };
        await logStateChangesAndNotify(finalId, null, newRecord, mockReqUser);

        result = { success: true, action: newRecord };
        break;
      }
      case 'update_action': {
        const { id, ...updates } = args;
        if (!id) {
          return res.status(400).json({ error: 'Missing action id for update.' });
        }
        const currentRes = await queryDb('gappify_action_items', 'select');
        const actions = currentRes.data || [];
        const existing = actions.find((a: any) => String(a.id).toUpperCase() === String(id).toUpperCase());
        if (!existing) {
          return res.status(404).json({ error: `Action item ${id} not found.` });
        }

        updates.updated_at = new Date().toISOString();
        await queryDb('gappify_action_items', 'update', { eq: { id: existing.id }, values: updates });
        
        const mockReqUser = { email: 'mcp-agent@gappify.com', name: 'MCP Agent', role: 'gappify_admin' };
        await logStateChangesAndNotify(existing.id, existing, updates, mockReqUser);

        result = { success: true, updated_id: existing.id, changes: updates };
        break;
      }
      case 'delete_action': {
        const { id } = args;
        if (!id) {
          return res.status(400).json({ error: 'Missing action id for deletion.' });
        }
        await queryDb('gappify_action_items', 'delete', { eq: { id } });
        result = { success: true, deleted_id: id };
        break;
      }
      case 'list_users': {
        const uRes = await queryDb('gappify_users', 'select');
        result = uRes.data || [];
        break;
      }
      case 'get_audit_logs': {
        const auditRes = await queryDb('gappify_audit_logs', 'select');
        result = auditRes.data || [];
        break;
      }
      default:
        return res.status(400).json({ error: `Unknown MCP tool: ${tool}` });
    }

    res.json({
      success: true,
      tool,
      result
    });
  } catch (err: any) {
    res.status(500).json({ error: 'MCP Tool execution error', message: err.message });
  }
});

app.get('/api/mcp/sse', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'connected', message: 'MCP SSE stream active for Gappify Project Tracker Agent' })}\n\n`);

  const interval = setInterval(() => {
    res.write(`data: ${JSON.stringify({ type: 'ping', timestamp: new Date().toISOString() })}\n\n`);
  }, 15000);

  req.on('close', () => {
    clearInterval(interval);
  });
});

export default app;
