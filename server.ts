import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Supabase credentials missing in server environment!');
}

const supabase = createClient(supabaseUrl || '', supabaseKey || '');

// Test connection on startup
supabase.from('app_state').select('id').limit(1).then(({ data, error }) => {
  if (error) {
    console.error('Supabase connection test failed:', error.message);
  } else {
    console.log('Supabase connection test successful.');
  }
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // Supabase API routes
  app.get('/api/data', async (req, res) => {
    try {
      if (!supabaseUrl || !supabaseKey) {
        return res.status(500).json({ error: 'Supabase configuration missing', details: 'VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set' });
      }

      console.log('GET /api/data - Fetching from Supabase...');
      const { data, error } = await supabase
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

  app.post('/api/save', async (req, res) => {
    try {
      if (!supabaseUrl || !supabaseKey) {
        return res.status(500).json({ error: 'Supabase configuration missing' });
      }

      const { team, projects, matrix } = req.body;
      console.log('POST /api/save - Saving data to Supabase...', { teamSize: team?.length });

      const { error } = await supabase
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

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const buildPath = path.join(process.cwd(), 'build');
    app.use(express.static(buildPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(buildPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer();
