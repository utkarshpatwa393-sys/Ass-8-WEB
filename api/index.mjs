import { connectDatabase, createApp } from '../server/src/index.js';

const app = createApp();

export default async function handler(req, res) {
  try {
    await connectDatabase();
    return app(req, res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: err?.message || 'Database connection failed',
      })
    );
  }
}
