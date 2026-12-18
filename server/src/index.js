import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { config } from './config.js';
import auditRoutes from './routes/audit.js';
import studentRoutes from './routes/students.js';
import { ensureSeeded } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: config.clientOrigin === '*' ? true : config.clientOrigin.split(',').map((s) => s.trim()),
    })
  );
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      geminiConfigured: Boolean(config.geminiApiKey),
    });
  });

  app.use('/api/students', studentRoutes);
  app.use('/api/audit', auditRoutes);

  // Serve built React bundle when deploying client + API together on a single host
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    const status = err.statusCode || (err.name === 'MulterError' ? 400 : 500);
    res.status(status).json({
      error: err.message || 'Internal server error',
      ...(err.code ? { code: err.code } : {}),
    });
  });

  return app;
}

let connectPromise = null;

export async function connectDatabase() {
  if (mongoose.connection.readyState === 1) return;
  if (process.env.VERCEL && !process.env.MONGODB_URI) {
    const err = new Error(
      'MONGODB_URI is not configured in Vercel Environment Variables.'
    );
    err.statusCode = 503;
    err.code = 'MONGODB_NOT_CONFIGURED';
    throw err;
  }
  if (!connectPromise) {
    connectPromise = mongoose
      .connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 })
      .then(async () => {
        if (config.autoSeed) {
          const res = await ensureSeeded();
          if (res.seeded) {
            console.log(`Auto-seeded ${res.count} cohort records.`);
          }
        }
      })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  return connectPromise;
}

async function start() {
  await connectDatabase();

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`DocLedger API listening on http://localhost:${config.port}`);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
