import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectionString, initDatabase } from './db.js';
import authRouter from './routes/auth.js';
import entriesRouter from './routes/entries.js';

dotenv.config();

const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());

let dbInitPromise = null;

function ensureDbInitialized() {
  if (!dbInitPromise) {
    dbInitPromise = initDatabase().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

app.use('/api', async (req, res, next) => {
  if (req.path === '/health') return next();
  if (process.env.VERCEL && !connectionString && !process.env.PGHOST) {
    return res.status(500).json({
      error: 'Database not configured. Add DATABASE_URL in Vercel Environment Variables and redeploy.',
    });
  }
  try {
    await ensureDbInitialized();
    next();
  } catch (err) {
    console.error('Database initialization error:', err);
    const code = err?.code ? ` (${err.code})` : '';
    res.status(500).json({ error: `Database connection failed${code}.` });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/auth', authRouter);
app.use('/api/entries', entriesRouter);

export { app, ensureDbInitialized };
export default app;
