import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadConfig } from './config.js';
import { getDb, createTables } from './db/client.js';
import { logger } from './lib/logger.js';
import { authMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/error-handler.js';
import { startPolling, syncAll } from './services/sync-service.js';

// Routes
import authRoutes from './routes/auth.js';
import clientRoutes from './routes/clients.js';
import deliverableRoutes from './routes/deliverables.js';
import chatRoutes from './routes/chat.js';
import shareRoutes from './routes/share.js';
import syncRoutes from './routes/sync.js';
import generateRoutes from './routes/generate.js';
import deployRoutes from './routes/deploy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  // ── Load Config ──────────────────────────────────────────────────────────
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }

  // ── Initialize Database ──────────────────────────────────────────────────
  const db = getDb();
  createTables(db);

  logger.info('DB_INITIALIZED', 'Banco de dados inicializado', { service: 'startup' });

  // ── Create Express App ───────────────────────────────────────────────────
  const app = express();

  // ── Global Middleware ────────────────────────────────────────────────────
  // CORS
  app.use((_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (_req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  // JSON body parser
  app.use(express.json());

  // Auth middleware (resolves auth context, does not reject)
  app.use(authMiddleware);

  // ── API Routes ───────────────────────────────────────────────────────────
  app.use('/api/auth', authRoutes);
  app.use('/api/clients', clientRoutes);
  app.use('/api/deliverables', deliverableRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/share', shareRoutes);
  app.use('/api/sync', syncRoutes);
  app.use('/api/generate', generateRoutes);
  app.use('/api/deploy', deployRoutes);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // ── Static Frontend (Production) ─────────────────────────────────────────
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, '..', 'dist');
    app.use(express.static(distPath));

    // SPA fallback — serve index.html for non-API routes
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // ── Error Handler (must be last) ─────────────────────────────────────────
  app.use(errorHandler);

  // ── Start Sync Polling ───────────────────────────────────────────────────
  startPolling(config.syncIntervalMs);

  // Run initial sync
  syncAll().catch((err) => {
    logger.warn('INITIAL_SYNC_FAILED', `Sincronização inicial falhou: ${err.message}`, {
      service: 'startup',
    });
  });

  // ── Start Server ─────────────────────────────────────────────────────────
  app.listen(config.portalPort, () => {
    logger.info('SERVER_STARTED', `Portal rodando em http://localhost:${config.portalPort}`, {
      service: 'startup',
    });
  });
}

main().catch((error) => {
  console.error('Erro fatal ao iniciar o servidor:', error);
  process.exit(1);
});
