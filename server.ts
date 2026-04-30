import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Supabase credentials missing in server environment!');
}

const supabase = createClient(supabaseUrl || '', supabaseKey || '');

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // Supabase API routes
  app.get('/api/data', async (req, res) => {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('team, projects, matrix')
        .eq('id', 1)
        .maybeSingle();

      if (error) throw error;
      res.json(data || { team: [], projects: [], matrix: [] });
    } catch (error) {
      console.error('Server error fetching Supabase data:', error);
      res.status(500).json({ error: 'Failed to fetch data from Supabase' });
    }
  });

  app.post('/api/save', async (req, res) => {
    try {
      const { team, projects, matrix } = req.body;
      const { error } = await supabase
        .from('app_state')
        .upsert({ 
          id: 1, 
          team, 
          projects, 
          matrix,
          updated_at: new Date().toISOString()
        }, { onConflict: 'id' });

      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      console.error('Server error saving to Supabase:', error);
      res.status(500).json({ error: 'Failed to save data to Supabase' });
    }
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
