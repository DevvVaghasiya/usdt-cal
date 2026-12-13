import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

export const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
      }
    : {
        host: process.env.PGHOST || 'localhost',
        port: Number(process.env.PGPORT) || 5432,
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE || 'usdt_calculator',
      }
);

/**
 * Ensures required PostgreSQL tables and indexes exist on startup.
 */
export async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(100) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS pnl_entries (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      buy_inr NUMERIC(18, 4) NOT NULL,
      buy_rate NUMERIC(18, 4) NOT NULL,
      buy_usdt NUMERIC(18, 6) NOT NULL,
      sell_inr NUMERIC(18, 4) NOT NULL,
      sell_rate NUMERIC(18, 4) NOT NULL,
      sell_usdt NUMERIC(18, 6) NOT NULL,
      profit NUMERIC(18, 6) NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_pnl_entries_user_created
    ON pnl_entries (user_id, created_at DESC);
  `);
}
