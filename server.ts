import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import serverApp from './src/serverApp';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Mount the core modular Express routes (endpoints, supabase, and oauth flows)
  app.use(serverApp);

  // Vite static/asset serving and Hot Module Replacement engine for Local Dev or cloud environment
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
