import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

export const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  '';

const isLocalDatabaseUrl =
  connectionString &&
  (connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1'));

export const pool = new Pool(
  connectionString
    ? {
        connectionString,
        ssl:
          isLocalDatabaseUrl || process.env.PGSSLMODE === 'disable'
            ? false
            : { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      }
    : {
        host: process.env.PGHOST || '127.0.0.1',
        port: Number(process.env.PGPORT) || 5432,
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE || 'usdt_calculator',
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      }
);

/**
 * Creates or upgrades the PostgreSQL schema. Run through `npm run migrate`.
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
      buyer_name VARCHAR(255) NOT NULL DEFAULT '',
      seller_name VARCHAR(255) NOT NULL DEFAULT '',
      payment_type VARCHAR(16) NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    ALTER TABLE pnl_entries
    ADD COLUMN IF NOT EXISTS buyer_name VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS seller_name VARCHAR(255) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS payment_type VARCHAR(16) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_pnl_entries_user_created
    ON pnl_entries (user_id, created_at DESC);
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_pnl_entries_user_payment_created
    ON pnl_entries (user_id, payment_type, created_at DESC);
  `);
}
