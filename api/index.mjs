import { connectDatabase, createApp } from '../server/src/index.js';

const app = createApp();

export default async function handler(req, res) {
  const pathOnly = (req.url || '').split('?')[0];
  if (pathOnly === '/api/health' && process.env.VERCEL && !process.env.MONGODB_URI) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: true,
        dbState: 'missing_mongodb_uri',
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
      })
    );
    return;
  }

  try {
    await connectDatabase();
    return app(req, res);
  } catch (err) {
    res.statusCode = err?.statusCode || 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err?.message || 'Database connection failed',
        ...(err?.code ? { code: err.code } : {}),
      })
    );
  }
}
